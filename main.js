 const API_BASE = "https://api.clockify.me/api/v1";
            const STORAGE_KEY = "clockify_api_key_local";

            const els = {
                apiKey: document.getElementById("apiKey"),
                year: document.getElementById("year"),
                earned: document.getElementById("earned"),
                currency: document.getElementById("currency"),
                onlyBillable: document.getElementById("onlyBillable"),
                fxRate: document.getElementById("fxRate"),
                loadBtn: document.getElementById("loadBtn"),
                clearBtn: document.getElementById("clearBtn"),
                status: document.getElementById("status"),
                totalHours: document.getElementById("totalHours"),
                avgDay: document.getElementById("avgDay"),
                avgWorkday: document.getElementById("avgWorkday"),
                avgMonth: document.getElementById("avgMonth"),
                earnedDay: document.getElementById("earnedDay"),
                earnedMonth: document.getElementById("earnedMonth"),
                hourlyRate: document.getElementById("hourlyRate"),
                entriesCount: document.getElementById("entriesCount"),
                rangeLabel: document.getElementById("rangeLabel"),
                daysCount: document.getElementById("daysCount"),
                monthsCount: document.getElementById("monthsCount"),
                workspaceLabel: document.getElementById("workspaceLabel")
            };

            async function fetchUsdToGelRate() {
                try {
                    setStatus("Fetching live USD → GEL rate...");

                    const res = await fetch(
                        "https://open.er-api.com/v6/latest/USD"
                    );

                    const data = await res.json();

                    if (!data?.rates?.GEL) {
                        throw new Error("Rate not found");
                    }

                    const rate = data.rates.GEL;

                    els.fxRate.value = rate.toFixed(4);

                    setStatus(
                        `Live rate loaded: 1 USD = ${rate.toFixed(4)} GEL`
                    );
                } catch (err) {
                    console.error(err);
                    setStatus(
                        "Could not fetch live rate. Using existing value."
                    );
                }
            }

            

            els.apiKey.value = localStorage.getItem(STORAGE_KEY) || "";

            els.apiKey.addEventListener("input", () => {
                localStorage.setItem(STORAGE_KEY, els.apiKey.value.trim());
            });

            els.clearBtn.addEventListener("click", () => {
                localStorage.removeItem(STORAGE_KEY);
                els.apiKey.value = "";
                setStatus("Saved key cleared.");
            });

            els.onlyBillable.addEventListener("change", updateDerivedOnly);
            els.currency.addEventListener("change", updateDerivedOnly);
            els.earned.addEventListener("input", updateDerivedOnly);
            els.fxRate.addEventListener("input", updateDerivedOnly);

            let lastSummary = null;

            els.loadBtn.addEventListener("click", async () => {
                try {
                    resetOutputs();
                    const apiKey = els.apiKey.value.trim();
                    const year = Number(els.year.value);

                    if (!apiKey)
                        throw new Error("Paste your Clockify API key first.");
                    if (!Number.isFinite(year) || year < 2000 || year > 2100) {
                        throw new Error("Enter a valid year.");
                    }

                    setStatus("Loading your Clockify profile...");
                    const profile = await clockifyGet("/user", apiKey, true);

                    const workspaceId =
                        profile.activeWorkspace || profile.defaultWorkspace;
                    const userId = profile.id;
                    if (!workspaceId || !userId) {
                        throw new Error(
                            "Could not read your workspaceId or userId from /user."
                        );
                    }

                    const now = new Date();
                    const rangeStart = new Date(
                        Date.UTC(year, 0, 1, 0, 0, 0, 0)
                    );
                    const yearEnd = new Date(
                        Date.UTC(year + 1, 0, 1, 0, 0, 0, 0)
                    );
                    const rangeEnd =
                        year === now.getUTCFullYear() ? now : yearEnd;

                    els.rangeLabel.textContent = `${formatDate(rangeStart)} → ${year === now.getUTCFullYear() ? formatDate(now) : formatDate(endOfDayUTC(yearEnd))}`;
                    els.workspaceLabel.textContent = `Workspace: ${workspaceId}`;

                    setStatus("Loading time entries...");
                    const entries = await getAllTimeEntries({
                        apiKey,
                        workspaceId,
                        userId,
                        start: rangeStart.toISOString(),
                        end: rangeEnd.toISOString()
                    });

                    const summary = summarizeEntries(
                        entries,
                        rangeStart,
                        rangeEnd,
                        els.onlyBillable.checked
                    );
                    lastSummary = summary;
                    renderSummary(summary);
                    setStatus(`Done. Loaded ${entries.length} entries.`);
                } catch (err) {
                    console.error(err);
                    setStatus(`Error: ${err.message}`, true);
                }
            });

            function updateDerivedOnly() {
                if (!lastSummary) return;
                renderSummary(lastSummary);
            }

            function renderSummary(summary) {
                const earnedTotal = Number(els.earned.value || 0);
                const currency = els.currency.value;
                const fxRate = Number(els.fxRate.value || 0) || 1;
                const convertedEarned =
                    currency === "GEL" ? earnedTotal * fxRate : earnedTotal;
                const moneySymbol = currency === "GEL" ? "₾" : "$";

                const totalHours = summary.totalMs / 36e5;
                const avgPerDay = totalHours / summary.rangeDays;
                const avgPerWorkday = summary.activeDays
                    ? totalHours / summary.activeDays
                    : 0;
                const avgPerMonth =
                    summary.monthsExact > 0
                        ? totalHours / summary.monthsExact
                        : 0;

                const earnedPerDay =
                    summary.rangeDays > 0
                        ? convertedEarned / summary.rangeDays
                        : 0;
                const earnedPerMonth =
                    summary.monthsExact > 0
                        ? convertedEarned / summary.monthsExact
                        : 0;
                const hourlyRate =
                    totalHours > 0 ? convertedEarned / totalHours : 0;

                els.totalHours.textContent = formatHours(totalHours);
                els.avgDay.textContent = formatHours(avgPerDay);
                els.avgWorkday.textContent = formatHours(avgPerWorkday);
                els.avgMonth.textContent = formatHours(avgPerMonth);

                els.earnedDay.textContent = formatMoney(
                    earnedPerDay,
                    moneySymbol
                );
                els.earnedMonth.textContent = formatMoney(
                    earnedPerMonth,
                    moneySymbol
                );
                els.hourlyRate.textContent = formatMoney(
                    hourlyRate,
                    moneySymbol
                );

                els.entriesCount.textContent = String(summary.entriesCount);
                els.daysCount.textContent = `Range days counted: ${summary.rangeDays.toFixed(2)} days`;
                els.monthsCount.textContent = `Exact months counted: ${summary.monthsExact.toFixed(2)}`;
            }

            function resetOutputs() {
                for (const id of [
                    "totalHours",
                    "avgDay",
                    "avgWorkday",
                    "avgMonth",
                    "earnedDay",
                    "earnedMonth",
                    "hourlyRate",
                    "entriesCount"
                ]) {
                    els[id].textContent = "—";
                }
                els.rangeLabel.textContent = "—";
                els.daysCount.textContent = "—";
                els.monthsCount.textContent = "—";
                els.workspaceLabel.textContent = "—";
            }

            function setStatus(message, isError = false) {
                els.status.textContent = message;
                els.status.className = isError ? "status bad" : "status";
            }

            async function clockifyGet(
                path,
                apiKey,
                includeMemberships = false
            ) {
                const url = new URL(API_BASE + path);
                if (includeMemberships)
                    url.searchParams.set("include-memberships", "true");

                const res = await fetch(url, {
                    headers: {
                        "X-Api-Key": apiKey,
                        Accept: "application/json"
                    }
                });

                if (!res.ok) {
                    let text = "";
                    try {
                        text = await res.text();
                    } catch {}
                    throw new Error(
                        `Clockify request failed (${res.status}): ${text || res.statusText}`
                    );
                }
                return res.json();
            }

            async function getAllTimeEntries({
                apiKey,
                workspaceId,
                userId,
                start,
                end
            }) {
                const all = [];
                const pageSize = 1000;
                let page = 1;

                while (true) {
                    const url = new URL(
                        `${API_BASE}/workspaces/${workspaceId}/user/${userId}/time-entries`
                    );
                    url.searchParams.set("start", start);
                    url.searchParams.set("end", end);
                    url.searchParams.set("page", String(page));
                    url.searchParams.set("page-size", String(pageSize));

                    const res = await fetch(url, {
                        headers: {
                            "X-Api-Key": apiKey,
                            Accept: "application/json"
                        }
                    });

                    if (!res.ok) {
                        let text = "";
                        try {
                            text = await res.text();
                        } catch {}
                        throw new Error(
                            `Time entries request failed (${res.status}): ${text || res.statusText}`
                        );
                    }

                    const data = await res.json();
                    if (!Array.isArray(data)) {
                        throw new Error(
                            "Unexpected time entries response format."
                        );
                    }

                    all.push(...data);
                    if (data.length < pageSize) break;
                    page += 1;
                }

                return all;
            }

            function summarizeEntries(
                entries,
                rangeStart,
                rangeEnd,
                onlyBillable
            ) {
                let totalMs = 0;
                const activeDays = new Set();

                for (const entry of entries) {
                    if (onlyBillable && !entry.billable) continue;
                    const interval = entry.timeInterval || {};
                    const start = interval.start
                        ? new Date(interval.start)
                        : null;
                    const durationMs = parseDurationToMs(interval.duration);

                    if (start && !Number.isNaN(start.getTime())) {
                        activeDays.add(formatLocalDateKey(start));
                    }

                    if (Number.isFinite(durationMs) && durationMs > 0) {
                        totalMs += durationMs;
                    } else if (start && interval.end) {
                        const end = new Date(interval.end);
                        if (!Number.isNaN(end.getTime()) && end > start) {
                            totalMs += end - start;
                        }
                    }
                }

                return {
                    totalMs,
                    entriesCount: entries.length,
                    activeDays: activeDays.size,
                    rangeDays: Math.max(
                        (rangeEnd - rangeStart) / 86400000,
                        0.000001
                    ),
                    monthsExact: exactMonthsBetween(rangeStart, rangeEnd)
                };
            }

            function exactMonthsBetween(start, end) {
                const startY = start.getUTCFullYear();
                const startM = start.getUTCMonth();
                const startD = start.getUTCDate();
                const endY = end.getUTCFullYear();
                const endM = end.getUTCMonth();
                const endD = end.getUTCDate();

                const monthDiff = (endY - startY) * 12 + (endM - startM);
                const dayFraction = (endD - startD) / 31;
                const value = monthDiff + dayFraction;

                return Math.max(value, 0.000001);
            }

            function parseDurationToMs(duration) {
                if (duration == null) return NaN;
                if (typeof duration === "number") return duration;

                const str = String(duration).trim();
                if (/^\d+(\.\d+)?$/.test(str)) return Number(str);

                const iso =
                    /^P(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)$/i;
                const m = str.match(iso);
                if (!m) return NaN;

                const hours = parseFloat(m[1] || "0");
                const mins = parseFloat(m[2] || "0");
                const secs = parseFloat(m[3] || "0");
                return (hours * 3600 + mins * 60 + secs) * 1000;
            }

            function formatHours(hours) {
                if (!Number.isFinite(hours)) return "—";
                return `${hours.toFixed(2)} h`;
            }

            function formatMoney(value, symbol = "$") {
                if (!Number.isFinite(value)) return "—";
                return `${symbol}${value.toFixed(2)}`;
            }

            function formatDate(date) {
                const y = date.getUTCFullYear();
                const m = String(date.getUTCMonth() + 1).padStart(2, "0");
                const d = String(date.getUTCDate()).padStart(2, "0");
                return `${y}-${m}-${d}`;
            }

            function endOfDayUTC(date) {
                const d = new Date(date);
                d.setUTCHours(23, 59, 59, 999);
                return d;
            }

            function formatLocalDateKey(date) {
                const y = date.getFullYear();
                const m = String(date.getMonth() + 1).padStart(2, "0");
                const d = String(date.getDate()).padStart(2, "0");
                return `${y}-${m}-${d}`;
            }

            fetchUsdToGelRate();