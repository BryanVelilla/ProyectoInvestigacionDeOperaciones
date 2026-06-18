const scenarios = {
  morning: { label: "Manana (08:00-12:00)", lambda: 6, mu: 8, servers: 1 },
  afternoon: { label: "Tarde (13:00-17:00)", lambda: 7, mu: 8, servers: 1 },
  closing: { label: "Cierre (17:00-19:00)", lambda: 4, mu: 8, servers: 1 },
};

const els = {
  form: document.querySelector("#simForm"),
  shift: document.querySelector("#shiftSelect"),
  lambda: document.querySelector("#lambdaInput"),
  mu: document.querySelector("#muInput"),
  servers: document.querySelector("#serversInput"),
  serversOutput: document.querySelector("#serversOutput"),
  reset: document.querySelector("#resetBtn"),
  quickActions: document.querySelector(".quick-actions"),
  statusStrip: document.querySelector("#statusStrip"),
  statusLabel: document.querySelector("#statusLabel"),
  statusText: document.querySelector("#statusText"),
  rho: document.querySelector("#rhoValue"),
  rhoHelp: document.querySelector("#rhoHelp"),
  wq: document.querySelector("#wqValue"),
  w: document.querySelector("#wValue"),
  lq: document.querySelector("#lqValue"),
  p0: document.querySelector("#p0Value"),
  waitReduction: document.querySelector("#waitReduction"),
  queueReduction: document.querySelector("#queueReduction"),
  interpretation: document.querySelector("#interpretation"),
  visualServers: document.querySelector("#visualServers"),
  queueVisual: document.querySelector("#queueVisual"),
};

function factorial(n) {
  let value = 1;
  for (let i = 2; i <= n; i += 1) value *= i;
  return value;
}

function queueModel(lambda, mu, servers) {
  const rho = lambda / (servers * mu);
  if (!Number.isFinite(rho) || rho >= 1) {
    return { stable: false, rho, p0: 0, lq: Infinity, l: Infinity, wq: Infinity, w: Infinity };
  }

  const traffic = lambda / mu;
  let sum = 0;
  for (let n = 0; n < servers; n += 1) {
    sum += Math.pow(traffic, n) / factorial(n);
  }
  const tail = Math.pow(traffic, servers) / (factorial(servers) * (1 - rho));
  const p0 = 1 / (sum + tail);
  const lq = (p0 * Math.pow(traffic, servers) * rho) / (factorial(servers) * Math.pow(1 - rho, 2));
  const l = lq + traffic;
  const wq = lq / lambda;
  const w = wq + 1 / mu;

  return { stable: true, rho, p0, lq, l, wq, w };
}

function formatNumber(value, digits = 2) {
  if (!Number.isFinite(value)) return "∞";
  return value.toLocaleString("es-CO", { maximumFractionDigits: digits, minimumFractionDigits: digits });
}

function formatMinutes(hours) {
  if (!Number.isFinite(hours)) return "∞";
  const minutes = hours * 60;
  return `${formatNumber(minutes, minutes >= 10 ? 1 : 2)} min`;
}

function formatPercent(value, digits = 1) {
  if (!Number.isFinite(value)) return "∞";
  return `${formatNumber(value * 100, digits)}%`;
}

function reduction(current, proposed) {
  if (!Number.isFinite(current) || current <= 0 || !Number.isFinite(proposed)) return null;
  return (current - proposed) / current;
}

function riskLevel(result) {
  if (!result.stable) return { key: "danger", label: "Sistema inestable", text: "La demanda supera la capacidad disponible." };
  if (result.rho >= 0.85) return { key: "danger", label: "Riesgo alto", text: "Operacion cercana a saturacion." };
  if (result.rho >= 0.7) return { key: "warning", label: "Riesgo medio", text: "El sistema funciona, pero con poca holgura." };
  return { key: "info", label: "Operacion saludable", text: "Capacidad suficiente para absorber variaciones." };
}

function selectedBaseline(lambda, mu) {
  const selected = scenarios[els.shift.value];
  if (selected) return queueModel(selected.lambda, selected.mu, 1);
  return queueModel(lambda, mu, 1);
}

function interpretationText(result, baseline, params) {
  if (!result.stable) {
    return `Con λ = ${params.lambda} y ${params.servers} asesor(es), el sistema no cumple la condicion ρ < 1. En la practica la cola tenderia a crecer sin control; se requiere aumentar asesores, acelerar el servicio o redistribuir llegadas.`;
  }

  const wait = result.wq * 60;
  const reductionWait = reduction(baseline.wq, result.wq);
  const advisorLoad = formatPercent(result.rho);
  const queue = formatNumber(result.lq, 3);

  if (result.rho >= 0.85) {
    return `El sistema esta en zona critica: cada asesor permanece ocupado el ${advisorLoad} del tiempo y la espera promedio es de ${formatMinutes(result.wq)}. Operativamente esto aumenta la probabilidad de abandono de clientes y ventas perdidas.`;
  }

  if (params.servers > 1 && reductionWait !== null && reductionWait > 0.5) {
    return `La configuracion propuesta descarga el punto critico: la espera baja ${formatPercent(reductionWait)} frente al M/M/1 de referencia y la cola promedio queda en ${queue} clientes. Es una mejora fuerte para la franja de mayor demanda.`;
  }

  if (wait <= 5) {
    return `El resultado es favorable: la espera promedio se mantiene por debajo de 5 minutos y la utilizacion por asesor es ${advisorLoad}. La tienda conserva margen para atender picos pequenos sin deteriorar el servicio.`;
  }

  return `El escenario es estable, pero todavia genera espera visible: ${formatMinutes(result.wq)} en cola y ${queue} clientes esperando en promedio. Conviene monitorear la franja o activar apoyo cuando λ aumente.`;
}

function updateVisual(result, servers) {
  els.visualServers.textContent = servers;
  els.queueVisual.innerHTML = "";
  const visibleQueue = Math.max(1, Math.min(10, Math.ceil(Number.isFinite(result.lq) ? result.lq : 10)));
  for (let i = 0; i < visibleQueue; i += 1) {
    const person = document.createElement("span");
    person.className = "queue-person";
    person.style.opacity = `${Math.max(0.35, 1 - i * 0.06)}`;
    els.queueVisual.appendChild(person);
  }
}

function calculate() {
  const params = {
    lambda: Number(els.lambda.value),
    mu: Number(els.mu.value),
    servers: Number(els.servers.value),
  };

  els.serversOutput.value = params.servers;
  els.serversOutput.textContent = params.servers;
  const result = queueModel(params.lambda, params.mu, params.servers);
  const baseline = selectedBaseline(params.lambda, params.mu);
  const risk = riskLevel(result);
  const waitDrop = reduction(baseline.wq, result.wq);
  const queueDrop = reduction(baseline.lq, result.lq);

  els.statusStrip.className = `status-strip ${risk.key}`;
  els.statusLabel.textContent = risk.label;
  els.statusText.textContent = risk.text;
  els.rho.textContent = formatPercent(result.rho);
  els.rhoHelp.textContent = params.servers === 1 ? "ocupacion del asesor" : "ocupacion por asesor";
  els.wq.textContent = formatMinutes(result.wq);
  els.w.textContent = formatMinutes(result.w);
  els.lq.textContent = formatNumber(result.lq, 3);
  els.p0.textContent = formatPercent(result.p0);
  els.waitReduction.textContent = waitDrop === null ? "-" : formatPercent(waitDrop);
  els.queueReduction.textContent = queueDrop === null ? "-" : formatPercent(queueDrop);
  els.interpretation.textContent = interpretationText(result, baseline, params);
  updateVisual(result, params.servers);
}

function loadScenario(key) {
  const scenario = scenarios[key];
  if (!scenario) return;
  els.lambda.value = scenario.lambda;
  els.mu.value = scenario.mu;
  els.servers.value = scenario.servers;
  calculate();
}

els.shift.addEventListener("change", () => {
  if (els.shift.value !== "custom") loadScenario(els.shift.value);
  calculate();
});

[els.lambda, els.mu, els.servers].forEach((input) => {
  input.addEventListener("input", () => {
    if (input !== els.servers) els.shift.value = "custom";
    calculate();
  });
});

els.reset.addEventListener("click", () => {
  els.shift.value = "afternoon";
  loadScenario("afternoon");
});

els.quickActions.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-scenario]");
  if (!button) return;
  const scenario = button.dataset.scenario;

  if (scenario === "current") {
    els.shift.value = "afternoon";
    els.lambda.value = 7;
    els.mu.value = 8;
    els.servers.value = 1;
  }

  if (scenario === "proposal") {
    els.shift.value = "afternoon";
    els.lambda.value = 7;
    els.mu.value = 8;
    els.servers.value = 2;
  }

  if (scenario === "stress") {
    els.shift.value = "custom";
    els.lambda.value = 9;
    els.mu.value = 8;
    els.servers.value = 2;
  }

  calculate();
});

loadScenario("afternoon");
