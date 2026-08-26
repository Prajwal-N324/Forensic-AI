/**
 * Forensic-AI Background Worker Thread
 * Handles heavy processing loops, timeline filtering, sorting,
 * full-text search indexes, and D3 graph link calculations.
 */

self.onmessage = function (e) {
  const { action, payload } = e.data;

  try {
    switch (action) {
      case "COMPUTE_TIMELINE_METRICS": {
        const { timeline, timeRange, maxDateStr } = payload;
        if (!timeline || timeline.length === 0) {
          self.postMessage({ action: "COMPUTE_TIMELINE_METRICS_SUCCESS", result: { timeline: [], linkWeights: {} } });
          return;
        }

        const maxDate = maxDateStr ? new Date(maxDateStr) : new Date(Math.max(...timeline.map(e => new Date(e.timestamp))));
        let minDate = new Date(0);

        if (timeRange === "Last 24 Hours") {
          minDate = new Date(maxDate.getTime() - 24 * 60 * 60 * 1000);
        } else if (timeRange === "Last 7 Days") {
          minDate = new Date(maxDate.getTime() - 7 * 24 * 60 * 60 * 1000);
        } else if (timeRange === "Last 30 Days") {
          minDate = new Date(maxDate.getTime() - 30 * 24 * 60 * 60 * 1000);
        }

        const filteredTimeline = timeline.filter(evt => {
          const t = new Date(evt.timestamp);
          return t >= minDate && t <= maxDate;
        });

        // Compute D3 Force Graph Link weights dynamically based on co-occurrence in this sub-timeline
        const linkWeights = {};
        filteredTimeline.forEach(evt => {
          if (evt.actor && evt.recipient && evt.recipient !== "None") {
            const key1 = `${evt.actor}::${evt.recipient}`;
            const key2 = `${evt.recipient}::${evt.actor}`;
            linkWeights[key1] = (linkWeights[key1] || 0) + 1;
            linkWeights[key2] = (linkWeights[key2] || 0) + 1;
          }
        });

        self.postMessage({
          action: "COMPUTE_TIMELINE_METRICS_SUCCESS",
          result: {
            timeline: filteredTimeline,
            linkWeights
          }
        });
        break;
      }

      case "CRITICAL_KEYWORD_SEARCH": {
        const { timeline, query } = payload;
        if (!timeline || !query) {
          self.postMessage({ action: "CRITICAL_KEYWORD_SEARCH_SUCCESS", result: [] });
          return;
        }

        const q = query.toLowerCase().trim();
        const matches = timeline.filter(evt => {
          const content = (evt.content || "").toLowerCase();
          const actor = (evt.actor || "").toLowerCase();
          const channel = (evt.channel || "").toLowerCase();
          return content.includes(q) || actor.includes(q) || channel.includes(q);
        });

        self.postMessage({ action: "CRITICAL_KEYWORD_SEARCH_SUCCESS", result: matches });
        break;
      }

      default:
        self.postMessage({ action: "ERROR", error: "Unknown action" });
    }
  } catch (err) {
    self.postMessage({ action: "ERROR", error: err.message });
  }
};
