(() => {
  // Condicional para navegadores sin soporte nativo de Popover API
  if (!Object.hasOwn(HTMLElement.prototype, "popover")) {
    const polyfill = document.createElement("script");
    polyfill.type = "module";
    polyfill.src = "https://unpkg.com/@oddbird/popover-polyfill@latest/dist/popover.min.js";
    document.head.appendChild(polyfill);
  }

const liveAnnouncer = document.getElementById("live-announcer");
const toastRegion = document.getElementById("toast-region");
const motionReducedQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

function announce(message) {
  if (!liveAnnouncer) return;
  liveAnnouncer.textContent = "";
  window.setTimeout(() => {
    liveAnnouncer.textContent = message;
  }, 20);
}

// Toast discreto con pausa invisible cuando la pestaña está oculta (Sonner pattern)
function showToast(message, durationMs = 2600) {
  if (!toastRegion) return;
  const toast = document.createElement("div");
  toast.className = "toast-item";
  toast.textContent = message;
  toastRegion.replaceChildren(toast);

  if (!motionReducedQuery.matches) {
    window.requestAnimationFrame(() => {
      toast.classList.add("is-visible");
    });
  } else {
    toast.classList.add("is-visible");
  }

  let remaining = durationMs;
  let startedAt = Date.now();
  let timerId = 0;

  const dismiss = () => {
    document.removeEventListener("visibilitychange", onVisibility);
    toast.classList.remove("is-visible");
    window.setTimeout(() => {
      toast.remove();
    }, motionReducedQuery.matches ? 0 : 180);
  };

  const startTimer = () => {
    startedAt = Date.now();
    timerId = window.setTimeout(dismiss, remaining);
  };

  const onVisibility = () => {
    if (document.hidden) {
      window.clearTimeout(timerId);
      remaining = Math.max(400, remaining - (Date.now() - startedAt));
    } else {
      startTimer();
    }
  };

  document.addEventListener("visibilitychange", onVisibility);
  if (!document.hidden) startTimer();
}

/* ==========================================================================
   1. Navegación responsive basada en medición real (modern-web-guidance)
   ========================================================================== */

const siteHeader = document.getElementById("site-header");
const headerInner = siteHeader?.querySelector(".header-inner");
const siteMenu = document.getElementById("site-menu");

if (siteHeader && headerInner && siteMenu) {
  let lastHeaderWidth = 0;
  let isCurrentlyWide = false;
  let measureRaf = 0;

  const updateNavigationLayout = (force = false) => {
    const currentWidth = headerInner.getBoundingClientRect().width;
    if (!force && !isCurrentlyWide && currentWidth <= lastHeaderWidth) {
      lastHeaderWidth = currentWidth;
      return;
    }
    lastHeaderWidth = currentWidth;

    const wasOpen =
      !isCurrentlyWide && siteMenu.matches(":popover-open");

    siteHeader.classList.add("is-measuring", "is-wide");
    siteMenu.removeAttribute("popover");

    const fitsInline = headerInner.scrollWidth <= headerInner.clientWidth + 1;
    isCurrentlyWide = fitsInline;

    if (fitsInline) {
      siteHeader.classList.add("is-wide");
      siteMenu.removeAttribute("popover");
    } else {
      siteHeader.classList.remove("is-wide");
      siteMenu.setAttribute("popover", "auto");
      if (wasOpen && typeof siteMenu.showPopover === "function") {
        try {
          siteMenu.showPopover();
        } catch {
          // Ignorar si ya está abierto o en transición
        }
      }
    }

    window.cancelAnimationFrame(measureRaf);
    measureRaf = window.requestAnimationFrame(() => {
      siteHeader.classList.remove("is-measuring");
    });
  };

  const navObserver = new ResizeObserver(() => updateNavigationLayout(false));
  navObserver.observe(siteHeader);
  navObserver.observe(siteMenu);

  if (document.fonts?.ready) {
    document.fonts.ready.then(() => updateNavigationLayout(true));
  }
  updateNavigationLayout(true);

  // Cerrar el popover al seleccionar un enlace o acción en modo colapsado
  siteMenu.addEventListener("click", (event) => {
    const target = event.target.closest("a, button");
    if (!target || isCurrentlyWide) return;
    if (typeof siteMenu.hidePopover === "function" && siteMenu.matches(":popover-open")) {
      siteMenu.hidePopover();
    }
  });

  // Resaltar sección activa con aria-current="page"
  const navLinks = Array.from(siteMenu.querySelectorAll('a[href^="#"]'));
  const sectionTargets = navLinks
    .map((link) => {
      const id = link.getAttribute("href")?.slice(1);
      const section = id ? document.getElementById(id) : null;
      return section ? { link, section } : null;
    })
    .filter(Boolean);

  if (sectionTargets.length > 0 && "IntersectionObserver" in window) {
    const sectionObserver = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible.length === 0) return;

        const topSection = visible[0].target;
        for (const item of sectionTargets) {
          if (item.section === topSection) {
            item.link.setAttribute("aria-current", "page");
          } else {
            item.link.removeAttribute("aria-current");
          }
        }
      },
      { rootMargin: "-28% 0px -58% 0px", threshold: [0.05, 0.25, 0.5] }
    );

    for (const item of sectionTargets) {
      sectionObserver.observe(item.section);
    }
  }
}

/* ==========================================================================
   2. Monitor neurofisiológico en <canvas> (PESS, PEM, EMG)
   ========================================================================== */

const monitorCanvas = document.getElementById("neuro-monitor");
const toggleMonitorBtn = document.getElementById("toggle-monitor");
const monitorStatus = document.getElementById("monitor-status");

if (monitorCanvas && toggleMonitorBtn && monitorStatus) {
  const ctx = monitorCanvas.getContext("2d");
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  let isRunning = !prefersReducedMotion.matches;
  let phase = 0;
  let rafId = 0;
  let lastTimestamp = 0;

  const syncMonitorUI = () => {
    if (isRunning) {
      monitorStatus.classList.remove("is-paused");
      monitorStatus.textContent = "Activo";
      toggleMonitorBtn.textContent = "Pausar trazado";
    } else {
      monitorStatus.classList.add("is-paused");
      monitorStatus.textContent = "En pausa";
      toggleMonitorBtn.textContent = "Reanudar trazado";
    }
  };

  // Formas de onda fisiológicamente plausibles para cada modalidad
  const pessWave = (u) => {
    // Complejo cortical N20/P25 periódico con línea basal serena
    const cycle = ((u % 1) + 1) % 1;
    const n20 = -1.15 * Math.exp(-Math.pow((cycle - 0.24) / 0.032, 2));
    const p25 = 0.95 * Math.exp(-Math.pow((cycle - 0.31) / 0.038, 2));
    const n35 = -0.35 * Math.exp(-Math.pow((cycle - 0.41) / 0.048, 2));
    return (n20 + p25 + n35) * 11 + Math.sin(u * Math.PI * 4) * 0.7;
  };

  const pemWave = (u) => {
    // Potencial evocado motor polifásico en ráfagas limpias
    const cycle = ((u % 1) + 1) % 1;
    const env = Math.exp(-Math.pow((cycle - 0.52) / 0.055, 2));
    const burst = Math.sin((cycle - 0.52) * 95) * env * 13;
    return burst + Math.sin(u * Math.PI * 2) * 0.5;
  };

  const emgWave = (u) => {
    // EMG libre de base tranquila sin descargas neurotónicas anómalas
    return (
      Math.sin(u * 29) * 1.1 +
      Math.sin(u * 67 + 1.4) * 0.75 +
      Math.sin(u * 113 + 0.6) * 0.45
    );
  };

  const drawFrame = () => {
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = monitorCanvas.getBoundingClientRect();
    const width = Math.max(300, Math.round(rect.width));
    const height = Math.max(112, Math.round(rect.height));

    if (monitorCanvas.width !== width * dpr || monitorCanvas.height !== height * dpr) {
      monitorCanvas.width = width * dpr;
      monitorCanvas.height = height * dpr;
    }

    ctx.save();
    ctx.scale(dpr, dpr);

    // Fondo oscuro clínico
    ctx.fillStyle = "#0b243b";
    ctx.fillRect(0, 0, width, height);

    // Grilla calibrada discreta
    ctx.strokeStyle = "rgba(127, 200, 232, 0.11)";
    ctx.lineWidth = 1;
    const cols = 10;
    const rows = 6;
    for (let i = 1; i < cols; i += 1) {
      const x = Math.round((width / cols) * i) + 0.5;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let j = 1; j < rows; j += 1) {
      const y = Math.round((height / rows) * j) + 0.5;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    const channels = [
      { y: height * 0.24, color: "#7FC8E8", fn: pessWave, freq: 2.3 },
      { y: height * 0.54, color: "#A4CAE9", fn: pemWave, freq: 1.7 },
      { y: height * 0.82, color: "#3E8CC0", fn: emgWave, freq: 1.4 }
    ];

    for (const ch of channels) {
      ctx.strokeStyle = ch.color;
      ctx.lineWidth = 1.6;
      ctx.lineJoin = "round";
      ctx.beginPath();

      const steps = Math.max(160, Math.floor(width / 2));
      for (let i = 0; i <= steps; i += 1) {
        const px = (i / steps) * width;
        const u = (i / steps) * ch.freq - phase * 0.35;
        const py = ch.y + ch.fn(u);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    ctx.restore();
  };

  const loop = (timestamp) => {
    if (!isRunning || document.hidden) return;
    if (!lastTimestamp) lastTimestamp = timestamp;
    const dt = Math.min(0.05, (timestamp - lastTimestamp) / 1000);
    lastTimestamp = timestamp;
    phase += dt;
    drawFrame();
    rafId = window.requestAnimationFrame(loop);
  };

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      window.cancelAnimationFrame(rafId);
    } else if (isRunning) {
      lastTimestamp = 0;
      rafId = window.requestAnimationFrame(loop);
    }
  });

  toggleMonitorBtn.addEventListener("click", () => {
    isRunning = !isRunning;
    lastTimestamp = 0;
    syncMonitorUI();
    if (isRunning) {
      rafId = window.requestAnimationFrame(loop);
      announce("Trazado neurofisiológico reanudado");
    } else {
      window.cancelAnimationFrame(rafId);
      drawFrame();
      announce("Trazado neurofisiológico en pausa");
    }
  });

  prefersReducedMotion.addEventListener("change", (event) => {
    if (event.matches) {
      isRunning = false;
      window.cancelAnimationFrame(rafId);
      syncMonitorUI();
      drawFrame();
    }
  });

  syncMonitorUI();
  drawFrame();
  if (isRunning) {
    rafId = window.requestAnimationFrame(loop);
  }

  const canvasResizeObserver = new ResizeObserver(() => drawFrame());
  canvasResizeObserver.observe(monitorCanvas);
}

/* ==========================================================================
   3. Selector interactivo de sedes y socios fundadores
   ========================================================================== */

const HUB_DATA = {
  leon: {
    stateId: "gua",
    city: "León, Guanajuato",
    region: "Cobertura Bajío y Centro del país",
    role: "Presidente del Consejo de Administración",
    doctor: "Dr. Eleazar Reynaldo Olvera Meza",
    initials: "EO",
    photo: "assets/images/equipo/dr-eleazar-olvera.jpg",
    specialty: "Médico especialista en Medicina de Rehabilitación, experto en el área de la neurofisiología clínica",
    summary:
      "Coordina atención intraoperatoria y estudios de electrodiagnóstico desde León hacia hospitales del Bajío y centro de México.",
    cta: "Coordinar en León",
    routes: ["guadalajara-leon", "leon-merida"]
  },
  guadalajara: {
    stateId: "jal",
    city: "Guadalajara, Jalisco",
    region: "Cobertura Occidente del país",
    role: "Secretario del Consejo de Administración",
    doctor: "Dr. Abraham Sprague Castro",
    initials: "AS",
    photo: "assets/images/equipo/dr-abraham-sprague.jpg",
    specialty: "Médico especialista en Medicina de Rehabilitación, experto en el área de la neurofisiología clínica",
    summary:
      "Encabeza la cobertura quirúrgica y de electrodiagnóstico en Guadalajara y la región occidente de México.",
    cta: "Coordinar en Guadalajara",
    routes: ["guadalajara-leon", "guadalajara-merida"]
  },
  merida: {
    stateId: "yuc",
    city: "Mérida, Yucatán",
    region: "Oficinas matriz · Península, Sureste y cobertura nacional",
    role: "Tesorero del Consejo de Administración",
    doctor: "Dr. Roberto Carlos Pech Argüelles",
    initials: "RP",
    photo: "assets/images/equipo/dr-roberto-pech.jpg",
    specialty: "Médico especialista en Medicina de Rehabilitación, experto en el área de la neurofisiología clínica",
    summary:
      "Responsable en las oficinas matriz de Neurosafe (Calle 33-A #472 / 472-F, Centro, 97000 Mérida, Yuc.). Coordina procedimientos en Yucatán y traslados en toda la República.",
    cta: "Coordinar en Mérida",
    routes: ["leon-merida", "guadalajara-merida"]
  }
};

const hubDetailEl = document.getElementById("hub-detail");
const hubCityEl = document.getElementById("hub-city");
const hubRegionEl = document.getElementById("hub-region");
const hubRoleEl = document.getElementById("hub-role");
const hubDoctorEl = document.getElementById("hub-doctor");
const hubSpecialtyEl = document.getElementById("hub-specialty");
const hubAvatarEl = document.getElementById("hub-avatar");
const hubSummaryEl = document.getElementById("hub-summary");
const hubCtaEl = document.getElementById("hub-cta");

const mapNodes = Array.from(document.querySelectorAll(".map-node[data-hub]"));
const mapStates = Array.from(document.querySelectorAll(".map-land-hub[data-state]"));
const directorCards = Array.from(document.querySelectorAll(".director-card[data-hub]"));
const conductionLines = Array.from(document.querySelectorAll(".conduction-line[data-route]"));
let hubSwitchTimer = 0;

function applyHubContent(data) {
  if (hubCityEl) hubCityEl.textContent = data.city;
  if (hubRegionEl) hubRegionEl.textContent = data.region;
  if (hubRoleEl) hubRoleEl.textContent = data.role;
  if (hubDoctorEl) hubDoctorEl.textContent = data.doctor;
  if (hubSpecialtyEl) hubSpecialtyEl.textContent = data.specialty;
  if (hubAvatarEl) {
    if (data.photo) {
      const img = document.createElement("img");
      img.src = data.photo;
      img.alt = data.doctor;
      img.width = 864;
      img.height = 1152;
      img.loading = "lazy";
      hubAvatarEl.replaceChildren(img);
    } else {
      const monogram = document.createElement("span");
      monogram.className = "hub-monogram";
      monogram.setAttribute("aria-hidden", "true");
      monogram.textContent = data.initials;
      hubAvatarEl.replaceChildren(monogram);
    }
  }
  if (hubSummaryEl) hubSummaryEl.textContent = data.summary;
  if (hubCtaEl) {
    hubCtaEl.textContent = data.cta;
    hubCtaEl.dataset.city = data.city;
  }
}

function selectHub(hubKey, shouldAnnounce = true, instant = false) {
  const data = HUB_DATA[hubKey];
  if (!data) return;

  for (const node of mapNodes) {
    const active = node.dataset.hub === hubKey;
    node.classList.toggle("is-active", active);
    node.setAttribute("aria-pressed", String(active));
  }

  for (const state of mapStates) {
    state.classList.toggle("is-active-state", state.dataset.state === data.stateId);
  }

  for (const card of directorCards) {
    const active = card.dataset.hub === hubKey;
    card.classList.toggle("is-active", active);
    card.setAttribute("aria-pressed", String(active));
  }

  for (const line of conductionLines) {
    const highlighted = data.routes.includes(line.dataset.route || "");
    line.classList.toggle("is-highlighted", highlighted);
  }

  window.clearTimeout(hubSwitchTimer);
  if (instant || motionReducedQuery.matches || !hubDetailEl) {
    hubDetailEl?.classList.remove("is-switching");
    applyHubContent(data);
  } else {
    hubDetailEl.classList.add("is-switching");
    hubSwitchTimer = window.setTimeout(() => {
      applyHubContent(data);
      hubDetailEl.classList.remove("is-switching");
    }, 110);
  }

  if (shouldAnnounce) {
    announce(`Sede seleccionada: ${data.city}, ${data.doctor}`);
  }
}

for (const card of directorCards) {
  card.addEventListener("click", (event) => {
    // Sin transición en activación por teclado (detail === 0)
    selectHub(card.dataset.hub || "leon", true, event.detail === 0);
  });
}

for (const node of mapNodes) {
  node.addEventListener("click", (event) => {
    selectHub(node.dataset.hub || "leon", true, event.detail === 0);
  });
  node.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      selectHub(node.dataset.hub || "leon", true, true);
    }
  });
}

/* ==========================================================================
   4. Copiado rápido al portapapeles
   ========================================================================== */

async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return true;
  }
  const helper = document.createElement("textarea");
  helper.value = text;
  helper.setAttribute("readonly", "");
  helper.style.position = "fixed";
  helper.style.opacity = "0";
  document.body.appendChild(helper);
  helper.select();
  const ok = document.execCommand("copy");
  helper.remove();
  return ok;
}

for (const btn of document.querySelectorAll("[data-copy]")) {
  const originalLabel = btn.textContent || "Copiar";
  let resetTimer = 0;

  btn.addEventListener("click", async () => {
    const value = btn.getAttribute("data-copy") || "";
    const label = btn.getAttribute("data-copy-label") || "Dato";
    try {
      await copyText(value);
      btn.textContent = `${label} copiado`;
      showToast(`${label} copiado al portapapeles`);
      announce(`${label} copiado al portapapeles: ${value}`);
      window.clearTimeout(resetTimer);
      resetTimer = window.setTimeout(() => {
        btn.textContent = originalLabel;
      }, 2200);
    } catch {
      announce(`No se pudo copiar automáticamente. Dato: ${value}`);
    }
  });
}

/* ==========================================================================
   5. Diálogo nativo de coordinación quirúrgica (WhatsApp, Correo, Copiar)
   ========================================================================== */

const WHATSAPP_NUMBER = "529991678579";
const CONTACT_EMAIL = "administracion@neurosafemx.com";

const contactDialog = document.getElementById("dialog-contacto");
const closeDialogBtn = document.getElementById("close-dialog");
const contactForm = document.getElementById("contact-form");
const formFeedback = document.getElementById("form-feedback");
const sendWhatsappBtn = document.getElementById("send-whatsapp-btn");
const copyRequestBtn = document.getElementById("copy-request-btn");
const cityInput = document.getElementById("field-city");
const serviceInput = document.getElementById("field-service");
const contactField = document.getElementById("field-contact");

function isValidEmailOrPhone(raw) {
  const value = raw.trim();
  if (!value) return false;
  if (value.includes("@")) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
  }
  const digits = value.replace(/\D/g, "");
  return digits.length >= 10 && digits.length <= 15;
}

function setFormFeedback(message, { isError = false, links = [] } = {}) {
  if (!formFeedback) return;
  formFeedback.classList.toggle("is-error", isError);
  formFeedback.replaceChildren();

  const text = document.createElement("p");
  text.textContent = message;
  formFeedback.appendChild(text);

  if (links.length > 0) {
    const linkRow = document.createElement("div");
    linkRow.className = "form-feedback-links";
    for (const item of links) {
      if (item.href) {
        const a = document.createElement("a");
        a.href = item.href;
        a.textContent = item.label;
        if (item.external) {
          a.target = "_blank";
          a.rel = "noopener noreferrer";
        }
        linkRow.appendChild(a);
      } else if (item.onClick) {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = item.label;
        b.addEventListener("click", item.onClick);
        linkRow.appendChild(b);
      }
    }
    formFeedback.appendChild(linkRow);
  }

  formFeedback.hidden = false;
}

function clearFormFeedback() {
  if (!formFeedback) return;
  formFeedback.hidden = true;
  formFeedback.classList.remove("is-error");
  formFeedback.replaceChildren();
}

function buildRequestParts() {
  if (!contactForm) return null;
  const data = new FormData(contactForm);
  const name = String(data.get("name") || "").trim();
  const city = String(data.get("city") || "").trim();
  const contact = String(data.get("contact") || "").trim();
  const hospital = String(data.get("hospital") || "").trim();
  const date = String(data.get("date") || "").trim();
  const service = String(data.get("service") || "Monitoreo intraoperatorio").trim();
  const notes = String(data.get("notes") || "").trim();

  const lines = [
    "Solicitud de coordinación (Neurosafe)",
    `Médico o coordinador: ${name}`,
    `Ciudad: ${city}`,
    `Contacto: ${contact}`,
    hospital ? `Hospital o institución: ${hospital}` : null,
    date ? `Fecha tentativa: ${date}` : null,
    `Servicio: ${service}`,
    notes ? `Notas: ${notes}` : null
  ].filter(Boolean);

  const subject = `Coordinación: ${service}${city ? ` (${city})` : ""}`;
  const body = lines.join("\n");

  return {
    subject,
    body,
    mailtoUrl: `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`,
    gmailUrl: `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(CONTACT_EMAIL)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`,
    whatsappUrl: `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(body)}`
  };
}

if (contactDialog) {
  for (const trigger of document.querySelectorAll("[data-open-contact]")) {
    trigger.addEventListener("click", () => {
      const presetCity = trigger.getAttribute("data-city");
      const presetService = trigger.getAttribute("data-service");
      if (cityInput && presetCity) cityInput.value = presetCity;
      if (serviceInput && presetService) serviceInput.value = presetService;
      clearFormFeedback();
      if (typeof contactDialog.showModal === "function") {
        contactDialog.showModal();
      } else {
        contactDialog.setAttribute("open", "");
      }
    });
  }

  closeDialogBtn?.addEventListener("click", () => {
    contactDialog.close();
  });

  // Fallback de light-dismiss si closedby="any" no es soportado
  if (!("closedBy" in HTMLDialogElement.prototype)) {
    contactDialog.addEventListener("click", (event) => {
      if (event.target === contactDialog) {
        contactDialog.close();
      }
    });
  }
}

if (contactForm && formFeedback) {
  const fields = Array.from(contactForm.querySelectorAll("input, select, textarea"));
  const supportsUserInvalid = CSS.supports("selector(:user-invalid)");
  const dirtyState = new WeakMap();
  const flagged = new WeakSet();
  const announced = new WeakSet();
  let errorAnnounceTimer = 0;
  let lastAnnouncedField = null;

  const linkError = (el, shown) => {
    const errorId = el.dataset.error;
    if (!errorId) return;
    const ids = (el.getAttribute("aria-describedby") || "")
      .split(/\s+/)
      .filter((id) => id && id !== errorId);
    if (shown) ids.push(errorId);
    if (ids.length > 0) el.setAttribute("aria-describedby", ids.join(" "));
    else el.removeAttribute("aria-describedby");
  };

  const applyCustomRules = (el) => {
    if (el === contactField) {
      const value = el.value.trim();
      if (!value) {
        el.setCustomValidity("Ingrese un teléfono de al menos 10 dígitos o un correo válido.");
      } else if (!isValidEmailOrPhone(value)) {
        el.setCustomValidity("Ingrese un teléfono de al menos 10 dígitos o un correo válido.");
      } else {
        el.setCustomValidity("");
      }
    } else if (el.required && !el.value.trim()) {
      el.setCustomValidity("Este campo es obligatorio.");
    } else {
      el.setCustomValidity("");
    }
  };

  const syncFieldAria = (el, shouldAnnounce = false) => {
    if (!el.matches?.("input, select, textarea")) return;
    applyCustomRules(el);
    const invalid =
      el.classList.contains("user-invalid-fallback") ||
      (supportsUserInvalid && el.matches(":user-invalid"));

    if (invalid) {
      el.setAttribute("aria-invalid", "true");
      linkError(el, true);
      flagged.add(el);
      if (shouldAnnounce && !announced.has(el) && el.dataset.error) {
        const errorNode = document.getElementById(el.dataset.error);
        if (errorNode) {
          announced.add(el);
          lastAnnouncedField = el;
          window.clearTimeout(errorAnnounceTimer);
          errorAnnounceTimer = window.setTimeout(() => {
            announce(errorNode.textContent || "Revise este campo.");
          }, 500);
        }
      }
    } else if (flagged.has(el) || el.getAttribute("aria-invalid") !== "true") {
      el.setAttribute("aria-invalid", "false");
      linkError(el, false);
      flagged.delete(el);
      announced.delete(el);
      if (lastAnnouncedField === el) {
        window.clearTimeout(errorAnnounceTimer);
        lastAnnouncedField = null;
      }
    }
  };

  const validateBeforeAction = () => {
    let firstInvalid = null;
    for (const el of fields) {
      applyCustomRules(el);
      if (!el.checkValidity()) {
        dirtyState.set(el, { hasInteracted: true, hasBlurred: true });
        el.classList.add("user-invalid-fallback");
        el.classList.remove("user-valid-fallback");
        announced.add(el);
        syncFieldAria(el, false);
        if (!firstInvalid) firstInvalid = el;
      } else {
        el.classList.remove("user-invalid-fallback");
        if (el.required && el.value.trim()) el.classList.add("user-valid-fallback");
        syncFieldAria(el, false);
      }
    }

    if (firstInvalid) {
      setFormFeedback(
        "Complete los 3 campos marcados con * para continuar.",
        { isError: true }
      );
      firstInvalid.focus();
      return false;
    }
    return true;
  };

  for (const el of fields) {
    applyCustomRules(el);
    el.setAttribute("aria-invalid", "false");
  }

  contactForm.addEventListener("blur", (event) => {
    const el = event.target;
    if (!el.matches?.("input, select, textarea")) return;
    applyCustomRules(el);
    if (!supportsUserInvalid) {
      const state = dirtyState.get(el) || { hasInteracted: false, hasBlurred: false };
      state.hasBlurred = true;
      dirtyState.set(el, state);
      if (state.hasInteracted) {
        const valid = el.validity.valid;
        el.classList.toggle("user-invalid-fallback", !valid);
        el.classList.toggle("user-valid-fallback", valid && el.required && Boolean(el.value.trim()));
      }
    }
    syncFieldAria(el, true);
  }, true);

  contactForm.addEventListener("input", (event) => {
    const el = event.target;
    if (!el.matches?.("input, select, textarea")) return;
    applyCustomRules(el);
    if (el.classList.contains("user-invalid-fallback") && el.validity.valid) {
      el.classList.remove("user-invalid-fallback");
      if (el.required && el.value.trim()) el.classList.add("user-valid-fallback");
    } else if (!supportsUserInvalid) {
      const state = dirtyState.get(el) || { hasInteracted: false, hasBlurred: false };
      state.hasInteracted = true;
      dirtyState.set(el, state);
      if (state.hasBlurred) {
        const valid = el.validity.valid;
        el.classList.toggle("user-invalid-fallback", !valid);
        el.classList.toggle("user-valid-fallback", valid && el.required && Boolean(el.value.trim()));
      }
    }
    syncFieldAria(el, false);
    if (formFeedback.classList.contains("is-error")) {
      clearFormFeedback();
    }
  });

  contactForm.addEventListener("invalid", (event) => {
    announced.add(event.target);
    syncFieldAria(event.target, false);
  }, true);

  const handleCopySummary = async () => {
    if (!validateBeforeAction()) return;
    const parts = buildRequestParts();
    if (!parts) return;
    try {
      await copyText(parts.body);
      setFormFeedback(
        "Solicitud copiada al portapapeles. Puede pegarla en su correo o en WhatsApp al +52 999 167 8579.",
        {
          links: [
            { label: "Abrir WhatsApp", href: parts.whatsappUrl, external: true },
            { label: "Abrir Gmail web", href: parts.gmailUrl, external: true }
          ]
        }
      );
      showToast("Solicitud copiada al portapapeles");
      announce("Solicitud de coordinación copiada al portapapeles.");
    } catch {
      setFormFeedback(
        "No fue posible copiar automáticamente. Puede enviarla directamente por WhatsApp o Gmail web.",
        {
          isError: true,
          links: [
            { label: "Abrir WhatsApp", href: parts.whatsappUrl, external: true },
            { label: "Abrir Gmail web", href: parts.gmailUrl, external: true }
          ]
        }
      );
    }
  };

  sendWhatsappBtn?.addEventListener("click", () => {
    if (!validateBeforeAction()) return;
    const parts = buildRequestParts();
    if (!parts) return;
    window.open(parts.whatsappUrl, "_blank", "noopener,noreferrer");
    setFormFeedback(
      "Abrimos WhatsApp con su solicitud lista. Si no se abrió, use estos accesos directos:",
      {
        links: [
          { label: "Abrir WhatsApp de nuevo", href: parts.whatsappUrl, external: true },
          { label: "Enviar por Gmail web", href: parts.gmailUrl, external: true },
          { label: "Copiar texto", onClick: handleCopySummary }
        ]
      }
    );
    announce("Abriendo WhatsApp con la solicitud de coordinación lista.");
  });

  contactForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!validateBeforeAction()) return;
    const parts = buildRequestParts();
    if (!parts) return;

    window.location.href = parts.mailtoUrl;
    setFormFeedback(
      "Intentamos abrir su aplicación de correo. El mensaje aún no se envía hasta que presione Enviar; si no se abrió, use Gmail web, WhatsApp o copie el texto:",
      {
        links: [
          { label: "Abrir en Gmail web", href: parts.gmailUrl, external: true },
          { label: "Enviar por WhatsApp", href: parts.whatsappUrl, external: true },
          { label: "Copiar texto", onClick: handleCopySummary }
        ]
      }
    );
    announce("Intentando abrir el borrador de correo para administracion@neurosafemx.com.");
  });

  copyRequestBtn?.addEventListener("click", handleCopySummary);
}

/* ==========================================================================
   6. Revelación sutil de fotografía editorial al entrar al viewport
   ========================================================================== */

const editorialFigures = Array.from(document.querySelectorAll(".editorial-figure"));
if (editorialFigures.length > 0 && "IntersectionObserver" in window && !motionReducedQuery.matches) {
  for (const fig of editorialFigures) {
    if (fig.getBoundingClientRect().top > window.innerHeight * 0.9) {
      fig.classList.add("will-reveal");
    }
  }
  const figObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-revealed");
          figObserver.unobserve(entry.target);
        }
      }
    },
    { threshold: 0.15 }
  );
  for (const fig of editorialFigures) {
    if (fig.classList.contains("will-reveal")) {
      figObserver.observe(fig);
    }
  }
}
})();
