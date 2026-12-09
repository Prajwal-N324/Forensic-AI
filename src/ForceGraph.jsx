import { useRef, useEffect, useState, useCallback, useMemo } from "react";
import * as d3 from "d3";
import { ZoomIn, ZoomOut, Maximize2, X } from "lucide-react";
import { getLinkMeta } from "./graphMeta";

/**
 * ForceGraph — High-Fidelity Forensic Correlation Mapping Component.
 * Features spacious concentric/force layout, curved multi-relationship edges,
 * click-to-focus neighborhood highlighting, and explicit relation-type badges.
 */

const PHONE_REGEX = /^(\+|00)?[0-9\-\s()]{6,20}$/;

function getNodeMeta(node) {
  const id = (node.id || "").toLowerCase();
  const type = node.type ? node.type.toLowerCase() : "";
  const role = node.role ? node.role.toLowerCase() : "";

  const isPhoneNumber = PHONE_REGEX.test((node.id || "").trim());
  const isEmail = (node.id || "").includes("@");

  if (id.includes("server") || id.includes("db") || id.includes("database") || id.includes("aegis") || id.includes("finance") || id.includes("hr")) {
    return {
      color: id.includes("finance") ? "#10b981" : "#a855f7",
      labelType: "ASSET",
      role: node.role || (id.includes("finance") ? "Finance DB" : "DB Server"),
      icon: "🖥️"
    };
  }
  if (id.includes("usb") || id.includes("device") || (id.includes("phone") && !isPhoneNumber)) {
    return {
      color: "#3b82f6",
      labelType: "DEVICE",
      role: "Device",
      icon: "📱"
    };
  }
  if (id.includes("ext") || id.includes("ip") || id.includes("203.")) {
    return {
      color: "#10b981",
      labelType: "EXTERNAL",
      role: "External IP",
      icon: "🌐"
    };
  }
  if (type === "suspect" || role.includes("suspect") || role.includes("lead") || id.includes("vance") || id.includes("ethan") || id.includes("s-1") || id.includes("s-3")) {
    return {
      color: "#f43f5e",
      labelType: "SUSPECT",
      role: node.role || "Suspect",
      icon: "🕵️"
    };
  }
  if (type === "flagged" || role.includes("flagged") || id.includes("wei") || id.includes("burner")) {
    return {
      color: "#f59e0b",
      labelType: "FLAGGED",
      role: node.role || "Flagged Node",
      icon: "⚠️"
    };
  }
  if (type === "victim" || role.includes("victim") || role.includes("target")) {
    return {
      color: "#38bdf8",
      labelType: "TARGET",
      role: node.role || "Target",
      icon: "🏛️"
    };
  }
  if (type === "contact" || type === "phone" || role.includes("contact") || isPhoneNumber || isEmail) {
    return {
      color: "#06b6d4",
      labelType: "CONTACT",
      role: node.role || (isPhoneNumber ? "Phone Contact" : "Contact"),
      icon: isEmail ? "✉️" : "📞"
    };
  }

  return {
    color: "#a855f7",
    labelType: "ASSOCIATE",
    role: node.role || "Associate",
    icon: "👤"
  };
}

function getNodeRadius(node, scale = 1) {
  const meta = getNodeMeta(node);
  const base = (() => {
    switch (meta.labelType) {
      case "ASSET":
        return 85;
      case "SUSPECT":
        return 125;
      case "ASSOCIATE":
      case "TARGET":
        return 210;
      case "CONTACT":
      case "DEVICE":
        return 275;
      case "EXTERNAL":
      case "FLAGGED":
        return 305;
      default:
        return 210;
    }
  })();
  return base * scale;
}

export default function ForceGraph({
  graphData,
  onNodeSelect,
  selectedNodeId,
  timeRange = "All Time",
  viewMode = "All Interactions",
  riskFilter = "All Risks",
  entityFilter = [],
  strengthThreshold = 0,
  activeCase = null,
  brushedRange = null,
  onResetFilters = null
}) {
  const svgRef = useRef(null);
  const containerRef = useRef(null);
  const zoomRef = useRef(null);
  const svgSelectionRef = useRef(null);
  const fitTransformRef = useRef(d3.zoomIdentity);

  const [dimensions, setDimensions] = useState({ width: 800, height: 540 });
  const [hoveredNodeId, setHoveredNodeId] = useState(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          setDimensions({ width, height });
        }
      }
    });
    ro.observe(container);
    return () => ro.disconnect();
  }, []);

  const handleZoomIn = useCallback(() => {
    if (svgSelectionRef.current && zoomRef.current) {
      svgSelectionRef.current.transition().duration(220).call(zoomRef.current.scaleBy, 1.25);
    }
  }, []);

  const handleZoomOut = useCallback(() => {
    if (svgSelectionRef.current && zoomRef.current) {
      svgSelectionRef.current.transition().duration(220).call(zoomRef.current.scaleBy, 0.8);
    }
  }, []);

  const handleFitView = useCallback(() => {
    if (svgSelectionRef.current && zoomRef.current && fitTransformRef.current) {
      svgSelectionRef.current.transition().duration(300).call(zoomRef.current.transform, fitTransformRef.current);
    }
  }, []);

  // Compute filtered graph & focus metadata cleanly in memoized pass
  const {
    filteredNodes: memoNodes,
    filteredLinks: memoLinks,
    filterSummary,
    focusSummary
  } = useMemo(() => {
    if (!graphData) {
      return {
        filteredNodes: [],
        filteredLinks: [],
        filterSummary: { active: false, shownNodes: 0, totalNodes: 0, shownLinks: 0 },
        focusSummary: null
      };
    }

    const rawNodes = (graphData.nodes || []).map((n) => ({ ...n }));
    let filteredNodes = rawNodes;
    let filteredLinks = (graphData.links || []).map((l) => ({
      ...l,
      source: typeof l.source === "object" && l.source ? l.source.id : l.source,
      target: typeof l.target === "object" && l.target ? l.target.id : l.target
    }));

    const phoneToNodeId = new Map();
    filteredNodes.forEach((n) => {
      if (n.phone) {
        phoneToNodeId.set(String(n.phone).trim(), n.id);
        phoneToNodeId.set(String(n.phone).replace(/[\s\-()]/g, ""), n.id);
      }
    });

    const resolveEndpointId = (val) => {
      const raw = String(val || "").trim();
      if (!raw) return "";
      if (phoneToNodeId.has(raw)) return phoneToNodeId.get(raw);
      const compact = raw.replace(/[\s\-()]/g, "");
      if (phoneToNodeId.has(compact)) return phoneToNodeId.get(compact);
      return raw;
    };

    const flaggedEntitiesSet = new Set();
    const highRiskEntitiesSet = new Set();

    filteredNodes.forEach((n) => {
      const meta = getNodeMeta(n);
      if (meta.labelType === "FLAGGED" || n.type === "flagged") {
        flaggedEntitiesSet.add(n.id);
        highRiskEntitiesSet.add(n.id);
      }
      if (meta.labelType === "SUSPECT" || n.type === "suspect") {
        highRiskEntitiesSet.add(n.id);
      }
    });

    if (activeCase) {
      (activeCase.flaggedContactsList || []).forEach((fc) => {
        if (!fc?.name) return;
        const id = resolveEndpointId(fc.name);
        flaggedEntitiesSet.add(id);
        if ((fc.risk || "").toLowerCase() === "high") {
          highRiskEntitiesSet.add(id);
        }
      });

      (activeCase.timeline || []).forEach((ev) => {
        if (ev.severity === "Suspicious") {
          if (ev.actor && ev.actor !== "None") {
            const actorId = resolveEndpointId(ev.actor);
            flaggedEntitiesSet.add(actorId);
            highRiskEntitiesSet.add(actorId);
          }
          if (ev.recipient && ev.recipient !== "None") {
            const recId = resolveEndpointId(ev.recipient);
            flaggedEntitiesSet.add(recId);
          }
        }
      });

      (activeCase.anomalies || []).forEach((anom) => {
        const text = `${anom.description || ""} ${anom.evidence || ""}`.toLowerCase();
        filteredNodes.forEach((n) => {
          if (text.includes(n.id.toLowerCase())) {
            flaggedEntitiesSet.add(n.id);
            if ((anom.risk || "").toLowerCase() === "high") {
              highRiskEntitiesSet.add(n.id);
            }
          }
        });
      });
    }

    const hasTimeline = activeCase && activeCase.timeline && activeCase.timeline.length > 0;
    const isBrushed = Boolean(brushedRange && brushedRange[0] && brushedRange[1]);
    const isTimeFiltered = isBrushed || (timeRange && timeRange !== "All Time" && timeRange !== "All Interactions" && timeRange !== "Custom range");

    if (hasTimeline && isTimeFiltered) {
      const commEvents = activeCase.timeline.filter((t) => t.type === "chat" || t.type === "call" || t.type === "message");
      const refEvents = commEvents.length > 0 ? commEvents : activeCase.timeline;
      const timestamps = refEvents.map((t) => new Date(t.timestamp).getTime()).filter((t) => !isNaN(t));
      const maxTime = timestamps.length > 0 ? Math.max(...timestamps) : 0;

      let cutoffTime = 0;
      let rangeEnd = maxTime;

      if (isBrushed) {
        cutoffTime = new Date(brushedRange[0]).getTime();
        rangeEnd = new Date(brushedRange[1]).getTime();
      } else if (maxTime > 0 && timeRange === "Last 24 Hours") {
        cutoffTime = maxTime - 24 * 60 * 60 * 1000;
      } else if (maxTime > 0 && timeRange === "Last 7 Days") {
        cutoffTime = maxTime - 7 * 24 * 60 * 60 * 1000;
      } else if (maxTime > 0 && timeRange === "Last 30 Days") {
        cutoffTime = maxTime - 30 * 24 * 60 * 60 * 1000;
      }

      if (cutoffTime > 0 || isBrushed) {
        const validEvents = activeCase.timeline.filter((t) => {
          const tTime = new Date(t.timestamp).getTime();
          return !isNaN(tTime) && tTime >= cutoffTime && tTime <= rangeEnd;
        });

        const pairKeyCounts = {};
        const nodeEventCounts = {};
        validEvents.forEach((e) => {
          const actorId = resolveEndpointId(e.actor);
          const recipientId = e.recipient && e.recipient !== "None" ? resolveEndpointId(e.recipient) : "";
          if (actorId) nodeEventCounts[actorId] = (nodeEventCounts[actorId] || 0) + 1;
          if (recipientId) nodeEventCounts[recipientId] = (nodeEventCounts[recipientId] || 0) + 1;
          if (actorId && recipientId && actorId !== recipientId) {
            pairKeyCounts[`${actorId}::${recipientId}`] = (pairKeyCounts[`${actorId}::${recipientId}`] || 0) + 1;
            pairKeyCounts[`${recipientId}::${actorId}`] = (pairKeyCounts[`${recipientId}::${actorId}`] || 0) + 1;
          }
        });

        filteredLinks = filteredLinks.map((l) => {
          const newValue = pairKeyCounts[`${l.source}::${l.target}`] || pairKeyCounts[`${l.target}::${l.source}`] || 0;
          return { ...l, value: newValue };
        });

        filteredNodes = filteredNodes
          .filter((n) => (nodeEventCounts[n.id] || 0) > 0)
          .map((n) => ({
            ...n,
            count: nodeEventCounts[n.id] || 0
          }));
      }
    }

    if (viewMode === "High Risk Only" || riskFilter === "High Risk") {
      filteredNodes = filteredNodes.filter((n) => highRiskEntitiesSet.has(n.id));
      const validNodeIds = new Set(filteredNodes.map((n) => n.id));
      filteredLinks = filteredLinks.filter((l) => validNodeIds.has(l.source) && validNodeIds.has(l.target));
    } else if (riskFilter === "Flagged Only") {
      filteredNodes = filteredNodes.filter((n) => flaggedEntitiesSet.has(n.id));
      const validNodeIds = new Set(filteredNodes.map((n) => n.id));
      filteredLinks = filteredLinks.filter((l) => validNodeIds.has(l.source) && validNodeIds.has(l.target));
    }

    if (entityFilter && entityFilter.length > 0) {
      filteredNodes = filteredNodes.filter((n) => {
        const meta = getNodeMeta(n);
        return entityFilter.some((filterVal) => {
          if (filterVal === "FLAGGED") {
            return meta.labelType === "FLAGGED" || flaggedEntitiesSet.has(n.id);
          }
          if (filterVal === "CONTACT") {
            return meta.labelType === "CONTACT" || Boolean(n.phone) || (n.role || "").toLowerCase().includes("contact");
          }
          return meta.labelType === filterVal;
        });
      });
      const validNodeIds = new Set(filteredNodes.map((n) => n.id));
      filteredLinks = filteredLinks.filter((l) => validNodeIds.has(l.source) && validNodeIds.has(l.target));
    }

    if (strengthThreshold > 0) {
      filteredLinks = filteredLinks.filter((l) => (l.value || 0) >= strengthThreshold);
      const connectedIds = new Set();
      filteredLinks.forEach((l) => {
        connectedIds.add(l.source);
        connectedIds.add(l.target);
      });
      filteredNodes = filteredNodes.filter((n) => connectedIds.has(n.id));
    }

    filteredLinks = filteredLinks.filter((l) => l.value > 0 || (l.type && l.type.toLowerCase().includes("contact")));

    const nodeIdsSet = new Set(filteredNodes.map((n) => n.id));
    filteredLinks = filteredLinks.filter((l) => nodeIdsSet.has(l.source) && nodeIdsSet.has(l.target));

    const hasActiveFilter =
      isTimeFiltered ||
      viewMode === "High Risk Only" ||
      riskFilter !== "All Risks" ||
      (entityFilter && entityFilter.length > 0) ||
      strengthThreshold > 0;

    let nextFocusSummary = null;
    if (selectedNodeId && nodeIdsSet.has(selectedNodeId)) {
      const neighbors = new Set();
      let linkCount = 0;
      filteredLinks.forEach((l) => {
        if (l.source === selectedNodeId || l.target === selectedNodeId) {
          neighbors.add(l.source === selectedNodeId ? l.target : l.source);
          linkCount++;
        }
      });
      nextFocusSummary = {
        name: selectedNodeId,
        neighborCount: neighbors.size,
        linkCount
      };
    }

    return {
      filteredNodes,
      filteredLinks,
      filterSummary: {
        active: hasActiveFilter,
        shownNodes: filteredNodes.length,
        totalNodes: rawNodes.length,
        shownLinks: filteredLinks.length
      },
      focusSummary: nextFocusSummary
    };
  }, [graphData, activeCase, brushedRange, timeRange, viewMode, riskFilter, entityFilter, strengthThreshold, selectedNodeId]);

  // Main D3 render & force simulation
  useEffect(() => {
    if (!graphData || !svgRef.current) return;
    const svgWidth = Math.max(360, dimensions.width - 24);
    const svgHeight = Math.max(460, dimensions.height - 24);

    const svg = d3.select(svgRef.current);
    svg.selectAll("*").remove();
    svgSelectionRef.current = svg;

    // Clone memoized graph data before D3 mutates x/y/source/target references
    const filteredNodes = memoNodes.map((n) => ({ ...n }));
    const filteredLinks = memoLinks.map((l) => ({ ...l }));
    const nodeIdsSet = new Set(filteredNodes.map((n) => n.id));

    // Group parallel links between the same unordered node pair so arcs never overlap
    const pairGroups = new Map();
    filteredLinks.forEach((l) => {
      const pairKey = [l.source, l.target].sort().join("::");
      if (!pairGroups.has(pairKey)) pairGroups.set(pairKey, []);
      pairGroups.get(pairKey).push(l);
    });
    pairGroups.forEach((group) => {
      const total = group.length;
      group.forEach((link, idx) => {
        if (total === 1) {
          link._curveOffset = 0;
        } else {
          const step = 38;
          link._curveOffset = (idx - (total - 1) / 2) * step;
        }
      });
    });

    // Compute focus neighborhood when a node is selected (or hovered in overview)
    const activeId = selectedNodeId || hoveredNodeId;
    const isFocused = Boolean(activeId && nodeIdsSet.has(activeId));
    const connectedNodeIds = new Set();
    const highlightedLinksSet = new Set();

    if (isFocused) {
      connectedNodeIds.add(activeId);
      filteredLinks.forEach((l) => {
        if (l.source === activeId || l.target === activeId) {
          connectedNodeIds.add(l.source);
          connectedNodeIds.add(l.target);
          highlightedLinksSet.add(l);
        }
      });
    }

    const defs = svg.append("defs");
    const addGlow = (id, deviation) => {
      const glow = defs.append("filter").attr("id", id).attr("x", "-50%").attr("y", "-50%").attr("width", "200%").attr("height", "200%");
      glow.append("feGaussianBlur").attr("stdDeviation", deviation).attr("result", "blur");
      glow.append("feComposite").attr("in", "SourceGraphic").attr("in2", "blur").attr("operator", "over");
    };
    addGlow("nodeGlow", 4);
    addGlow("nodeGlowStrong", 10);
    addGlow("linkGlow", 2);

    const g = svg.append("g");

    svg.insert("rect", ":first-child")
      .attr("width", svgWidth)
      .attr("height", svgHeight)
      .attr("fill", "transparent")
      .style("pointer-events", "all")
      .on("click", () => onNodeSelect && onNodeSelect(null));

    const scaleFactor = Math.max(1, Math.sqrt(Math.max(filteredNodes.length, 4) / 7));

    // Concentric Dashed Radar Rings
    [95, 165, 240, 305].forEach((r) => {
      g.append("circle")
        .attr("cx", svgWidth / 2)
        .attr("cy", svgHeight / 2)
        .attr("r", r * scaleFactor)
        .attr("fill", "none")
        .attr("stroke", "rgba(148, 163, 184, 0.06)")
        .attr("stroke-width", 1)
        .attr("stroke-dasharray", "4,6");
    });

    const zoomBehavior = d3.zoom()
      .scaleExtent([0.35, 3])
      .on("zoom", (event) => g.attr("transform", event.transform));
    zoomRef.current = zoomBehavior;
    svg.call(zoomBehavior);

    // Spacious force simulation
    const simulation = d3.forceSimulation(filteredNodes)
      .force("radial", d3.forceRadial((d) => getNodeRadius(d, scaleFactor), svgWidth / 2, svgHeight / 2).strength(0.35))
      .force("link", d3.forceLink(filteredLinks).id((d) => d.id).distance((d) => {
        if (d.type && d.type.toLowerCase().includes("contact")) return 135 * scaleFactor;
        return 210 * scaleFactor;
      }).strength(0.55))
      .force("charge", d3.forceManyBody().strength(-720 * scaleFactor))
      .force("center", d3.forceCenter(svgWidth / 2, svgHeight / 2))
      .force("collision", d3.forceCollide().radius(68 * scaleFactor).strength(0.9));

    // Pre-settle simulation before drawing so initial layout is stable & auto-fitted
    simulation.stop();
    for (let i = 0; i < 160; i++) {
      simulation.tick();
    }

    // Compute auto-fit transform so all nodes and labels fit cleanly inside the canvas
    if (filteredNodes.length > 0) {
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      filteredNodes.forEach((n) => {
        if (n.x < minX) minX = n.x;
        if (n.x > maxX) maxX = n.x;
        if (n.y < minY) minY = n.y;
        if (n.y > maxY) maxY = n.y;
      });
      const pad = 90;
      const boxW = Math.max(120, maxX - minX + pad * 2);
      const boxH = Math.max(120, maxY - minY + pad * 2);
      const fitScale = Math.min(1.05, Math.max(0.45, Math.min(svgWidth / boxW, svgHeight / boxH)));
      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;
      const initialTransform = d3.zoomIdentity
        .translate(svgWidth / 2 - cx * fitScale, svgHeight / 2 - cy * fitScale)
        .scale(fitScale);
      fitTransformRef.current = initialTransform;
      svg.call(zoomBehavior.transform, initialTransform);
    }

    // Helper to compute curved path geometry & midpoint label coordinates
    function getLinkGeometry(d) {
      const x1 = d.source.x;
      const y1 = d.source.y;
      const x2 = d.target.x;
      const y2 = d.target.y;
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.hypot(dx, dy) || 1;
      const offset = d._curveOffset || 0;

      // Always keep perpendicular direction deterministic relative to sorted node IDs
      const sId = typeof d.source === "object" ? d.source.id : d.source;
      const tId = typeof d.target === "object" ? d.target.id : d.target;
      const sign = sId < tId ? 1 : -1;
      const nx = (-dy / len) * sign;
      const ny = (dx / len) * sign;

      const cx = (x1 + x2) / 2 + nx * offset * 1.4;
      const cy = (y1 + y2) / 2 + ny * offset * 1.4;

      // Quadratic Bezier point at t = 0.5
      const labelX = 0.25 * x1 + 0.5 * cx + 0.25 * x2;
      const labelY = 0.25 * y1 + 0.5 * cy + 0.25 * y2;

      const pathData = offset === 0
        ? `M${x1},${y1} L${x2},${y2}`
        : `M${x1},${y1} Q${cx},${cy} ${x2},${y2}`;

      return { pathData, labelX, labelY };
    }

    // Render curved links
    const linkGroup = g.append("g").attr("class", "links");
    const linkElements = linkGroup
      .selectAll("g")
      .data(filteredLinks)
      .join("g");

    const linkPaths = linkElements
      .append("path")
      .attr("fill", "none")
      .attr("stroke", (d) => getLinkMeta(d.type).color)
      .attr("stroke-width", (d) => {
        if (isFocused && highlightedLinksSet.has(d)) return 2.8;
        return 1.6;
      })
      .attr("stroke-dasharray", (d) => getLinkMeta(d.type).dash)
      .attr("filter", (d) => (isFocused && highlightedLinksSet.has(d) ? "url(#linkGlow)" : null))
      .style("opacity", (d) => {
        if (!isFocused) return 0.45;
        return highlightedLinksSet.has(d) ? 0.95 : 0.04;
      })
      .style("transition", "opacity 0.2s ease");

    // Relationship Pill Badges along links (shown prominently for highlighted links!)
    const linkBadges = linkElements
      .append("g")
      .style("pointer-events", "none")
      .style("display", (d) => {
        if (isFocused) {
          return highlightedLinksSet.has(d) ? "block" : "none";
        }
        // In unfocused overview, keep dense graphs ultra-clean; only show compact counts on sparse graphs
        return filteredLinks.length <= 10 ? "block" : "none";
      });

    linkBadges.each(function (d) {
      const group = d3.select(this);
      const meta = getLinkMeta(d.type);
      const labelText = isFocused
        ? `${meta.name}${d.value > 0 ? ` (${d.value})` : ""}`
        : String(d.value || 1);

      const textWidth = Math.max(24, labelText.length * 6.4 + 14);
      const pillHeight = isFocused ? 18 : 15;

      group
        .append("rect")
        .attr("x", -textWidth / 2)
        .attr("y", -pillHeight / 2)
        .attr("width", textWidth)
        .attr("height", pillHeight)
        .attr("rx", pillHeight / 2)
        .attr("fill", "#0b1220")
        .attr("stroke", meta.color)
        .attr("stroke-width", isFocused ? 1.2 : 0.9)
        .style("opacity", 0.96);

      group
        .append("text")
        .attr("fill", isFocused ? "#f8fafc" : meta.color)
        .attr("font-size", isFocused ? "9.5px" : "8.5px")
        .attr("font-weight", 700)
        .attr("font-family", "var(--font-mono, monospace)")
        .attr("text-anchor", "middle")
        .attr("dominant-baseline", "central")
        .text(labelText);
    });

    // Render nodes
    const nodeGroup = g.append("g").attr("class", "nodes");
    const nodeElements = nodeGroup
      .selectAll("g")
      .data(filteredNodes)
      .join("g")
      .style("cursor", "pointer")
      .style("opacity", (d) => {
        if (!isFocused) return 1;
        return connectedNodeIds.has(d.id) ? 1 : 0.14;
      })
      .style("transition", "opacity 0.2s ease")
      .call(
        d3.drag()
          .on("start", (event, d) => {
            if (!event.active) simulation.alphaTarget(0.15).restart();
            d.fx = d.x;
            d.fy = d.y;
          })
          .on("drag", (event, d) => {
            d.fx = event.x;
            d.fy = event.y;
          })
          .on("end", (event, d) => {
            if (!event.active) simulation.alphaTarget(0);
            d.fx = null;
            d.fy = null;
          })
      )
      .on("mouseenter", (event, d) => {
        if (!selectedNodeId) setHoveredNodeId(d.id);
      })
      .on("mouseleave", () => {
        if (!selectedNodeId) setHoveredNodeId(null);
      })
      .on("click", (event, d) => {
        event.stopPropagation();
        if (!onNodeSelect) return;
        // Toggle off if clicking the already-selected person
        onNodeSelect(d.id === selectedNodeId ? null : d);
      });

    // Outer glow halo ring
    nodeElements
      .append("circle")
      .attr("r", (d) => (d.id === selectedNodeId ? 30 : 25))
      .attr("fill", "none")
      .attr("stroke", (d) => getNodeMeta(d).color)
      .attr("stroke-width", (d) => (d.id === selectedNodeId ? 2.6 : 1.6))
      .style("opacity", (d) => {
        if (d.id === selectedNodeId) return 0.95;
        if (isFocused && connectedNodeIds.has(d.id)) return 0.7;
        return 0.25;
      })
      .attr("filter", (d) => (d.id === selectedNodeId || (isFocused && connectedNodeIds.has(d.id)) ? "url(#nodeGlowStrong)" : "url(#nodeGlow)"));

    // Inner dark node circle
    nodeElements
      .append("circle")
      .attr("r", (d) => (d.id === selectedNodeId ? 21 : 18))
      .attr("fill", "#0b1220")
      .attr("stroke", (d) => getNodeMeta(d).color)
      .attr("stroke-width", (d) => (d.id === selectedNodeId ? 2.2 : 1.5));

    // Icon
    nodeElements
      .append("text")
      .attr("text-anchor", "middle")
      .attr("dy", "5px")
      .attr("font-size", (d) => (d.id === selectedNodeId ? "15px" : "13px"))
      .text((d) => getNodeMeta(d).icon);

    // Label backing pill so labels stay readable over lines
    nodeElements.each(function (d) {
      const group = d3.select(this);
      const meta = getNodeMeta(d);
      const displayName = d.id.length > 22 ? `${d.id.slice(0, 20)}…` : d.id;
      const pillW = Math.max(66, displayName.length * 6.2 + 12);

      group
        .append("rect")
        .attr("x", -pillW / 2)
        .attr("y", 27)
        .attr("width", pillW)
        .attr("height", 26)
        .attr("rx", 5)
        .attr("fill", "rgba(7, 12, 22, 0.88)")
        .attr("stroke", d.id === selectedNodeId ? meta.color : "rgba(255,255,255,0.08)")
        .attr("stroke-width", d.id === selectedNodeId ? 1.2 : 0.7);

      group
        .append("text")
        .attr("dy", 38)
        .attr("text-anchor", "middle")
        .attr("fill", "#f8fafc")
        .attr("font-size", "10px")
        .attr("font-weight", 700)
        .text(displayName);

      group
        .append("text")
        .attr("dy", 49)
        .attr("text-anchor", "middle")
        .attr("fill", meta.color)
        .attr("font-size", "7.5px")
        .attr("font-weight", 800)
        .text(meta.labelType);

      if (d.phone && isFocused && connectedNodeIds.has(d.id)) {
        group
          .append("text")
          .attr("dy", 62)
          .attr("text-anchor", "middle")
          .attr("fill", "#94a3b8")
          .attr("font-size", "8px")
          .attr("font-family", "var(--font-mono, monospace)")
          .text(d.phone);
      }
    });

    const updatePositions = () => {
      linkPaths.attr("d", (d) => getLinkGeometry(d).pathData);
      linkBadges.attr("transform", (d) => {
        const { labelX, labelY } = getLinkGeometry(d);
        return `translate(${labelX}, ${labelY})`;
      });
      nodeElements.attr("transform", (d) => `translate(${d.x}, ${d.y})`);
    };

    // Draw immediately using pre-settled positions and keep updating on drag
    updatePositions();
    simulation.on("tick", updatePositions);

    return () => simulation.stop();
  }, [graphData, memoNodes, memoLinks, dimensions, selectedNodeId, hoveredNodeId, onNodeSelect]);

  return (
    <div
      ref={containerRef}
      style={{
        width: "100%",
        height: "100%",
        minHeight: "540px",
        display: "flex",
        flexDirection: "column",
        position: "relative",
        backgroundColor: "#070c16",
        borderRadius: "8px",
        border: "1px solid var(--border-color)",
        padding: "0.75rem"
      }}
    >
      <svg
        ref={svgRef}
        width={Math.max(360, dimensions.width - 24)}
        height={Math.max(460, dimensions.height - 24)}
        style={{
          display: "block",
          background: "radial-gradient(circle at center, #0c1324 0%, #070a13 100%)",
          borderRadius: "6px"
        }}
      />

      {/* Top-Left Filter / Focus Status Banners */}
      <div
        style={{
          position: "absolute",
          top: "1.25rem",
          left: "1.25rem",
          display: "flex",
          flexDirection: "column",
          gap: "0.45rem",
          alignItems: "flex-start"
        }}
      >
        {filterSummary.active && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.55rem",
              padding: "0.35rem 0.65rem",
              background: "rgba(11, 18, 32, 0.92)",
              border: "1px solid rgba(6, 182, 212, 0.4)",
              borderRadius: "6px",
              fontSize: "0.74rem",
              color: "#e2e8f0"
            }}
          >
            <span>
              Filter Active: <strong style={{ color: "#22d3ee" }}>{filterSummary.shownNodes}/{filterSummary.totalNodes}</strong> entities •{" "}
              <strong>{filterSummary.shownLinks}</strong> connections
            </span>
          </div>
        )}

        {focusSummary && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.65rem",
              padding: "0.45rem 0.75rem",
              background: "rgba(11, 18, 32, 0.94)",
              border: "1px solid rgba(56, 189, 248, 0.45)",
              borderRadius: "6px",
              boxShadow: "0 4px 16px rgba(0, 0, 0, 0.4)",
              fontSize: "0.78rem",
              color: "#f8fafc"
            }}
          >
            <span>
              Focused: <strong style={{ color: "#38bdf8" }}>{focusSummary.name}</strong> •{" "}
              <span style={{ color: "#94a3b8" }}>
                {focusSummary.neighborCount} connected {focusSummary.neighborCount === 1 ? "contact" : "contacts"} ({focusSummary.linkCount}{" "}
                {focusSummary.linkCount === 1 ? "relation" : "relations"})
              </span>
            </span>
            <button
              type="button"
              onClick={() => onNodeSelect && onNodeSelect(null)}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "0.25rem",
                background: "rgba(255,255,255,0.08)",
                border: "1px solid rgba(255,255,255,0.15)",
                color: "#e2e8f0",
                borderRadius: "4px",
                padding: "0.2rem 0.45rem",
                fontSize: "0.7rem",
                cursor: "pointer"
              }}
            >
              <X size={12} /> Show All
            </button>
          </div>
        )}
      </div>

      {/* Empty Filter State Overlay (never leave a blank void) */}
      {filterSummary.active && filterSummary.shownNodes === 0 && (
        <div
          style={{
            position: "absolute",
            top: "50%",
            left: "50%",
            transform: "translate(-50%, -50%)",
            padding: "1.25rem 1.5rem",
            background: "rgba(11, 18, 32, 0.95)",
            border: "1px solid rgba(245, 158, 11, 0.4)",
            borderRadius: "8px",
            textAlign: "center",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "0.6rem",
            maxWidth: "340px"
          }}
        >
          <strong style={{ color: "#f8fafc", fontSize: "0.9rem" }}>No Entities Match Active Filters</strong>
          <span style={{ color: "#94a3b8", fontSize: "0.78rem", lineHeight: 1.4 }}>
            Adjust the Risk, Entity, Time Range, or Strength filters to view matching connections.
          </span>
          {onResetFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              style={{
                marginTop: "0.25rem",
                padding: "0.4rem 0.85rem",
                background: "rgba(6, 182, 212, 0.2)",
                border: "1px solid #06b6d4",
                color: "#22d3ee",
                borderRadius: "5px",
                fontSize: "0.76rem",
                fontWeight: 700,
                cursor: "pointer"
              }}
            >
              Reset Filters
            </button>
          )}
        </div>
      )}

      {/* Zoom & Fit Controls (top-right) */}
      <div
        style={{
          position: "absolute",
          top: "1.25rem",
          right: "1.25rem",
          display: "flex",
          gap: "0.35rem"
        }}
      >
        <button
          type="button"
          onClick={handleZoomIn}
          title="Zoom In"
          style={{
            background: "rgba(11, 18, 32, 0.92)",
            border: "1px solid rgba(255,255,255,0.12)",
            color: "#e2e8f0",
            borderRadius: "5px",
            padding: "0.35rem",
            cursor: "pointer",
            display: "flex",
            alignItems: "center"
          }}
        >
          <ZoomIn size={14} />
        </button>
        <button
          type="button"
          onClick={handleZoomOut}
          title="Zoom Out"
          style={{
            background: "rgba(11, 18, 32, 0.92)",
            border: "1px solid rgba(255,255,255,0.12)",
            color: "#e2e8f0",
            borderRadius: "5px",
            padding: "0.35rem",
            cursor: "pointer",
            display: "flex",
            alignItems: "center"
          }}
        >
          <ZoomOut size={14} />
        </button>
        <button
          type="button"
          onClick={handleFitView}
          title="Fit Graph to Screen"
          style={{
            background: "rgba(11, 18, 32, 0.92)",
            border: "1px solid rgba(255,255,255,0.12)",
            color: "#e2e8f0",
            borderRadius: "5px",
            padding: "0.35rem 0.5rem",
            fontSize: "0.7rem",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: "0.25rem"
          }}
        >
          <Maximize2 size={13} /> Fit
        </button>
      </div>

      {/* Legend Block */}
      <div
        style={{
          position: "absolute",
          bottom: "1.25rem",
          left: "1.25rem",
          display: "flex",
          flexDirection: "column",
          gap: "0.35rem",
          padding: "0.55rem 0.75rem",
          background: "rgba(10, 15, 26, 0.9)",
          border: "1px solid rgba(255,255,255,0.08)",
          borderRadius: "6px",
          fontSize: "0.68rem",
          color: "#9ca3af"
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "6px",
            borderBottom: "1px solid rgba(255,255,255,0.06)",
            paddingBottom: "0.25rem",
            marginBottom: "0.15rem",
            fontWeight: 700,
            color: "#fff"
          }}
        >
          <span>Interaction Map Legend</span>
        </div>
        <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
          <span style={{ width: 12, height: 2, background: "#3b82f6", display: "inline-block" }} /> Voice Call
        </span>
        <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
          <span style={{ width: 12, height: 2, background: "#10b981", display: "inline-block" }} /> WhatsApp / Signal / Chat
        </span>
        <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
          <span style={{ width: 12, height: 2, background: "#a855f7", display: "inline-block" }} /> Email
        </span>
        <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
          <span style={{ width: 12, height: 2, background: "#f97316", display: "inline-block" }} /> File / Data Leak
        </span>
        <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
          <span style={{ width: 12, height: 2, background: "#f59e0b", display: "inline-block" }} /> Coordination / Burner
        </span>
        <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
          <span style={{ width: 12, height: 2, background: "#ef4444", display: "inline-block" }} /> Threat / Extortion
        </span>
      </div>

      <div
        style={{
          position: "absolute",
          bottom: "1.25rem",
          right: "1.25rem",
          padding: "0.3rem 0.55rem",
          background: "rgba(10, 15, 26, 0.85)",
          border: "1px solid rgba(255,255,255,0.06)",
          borderRadius: "4px",
          fontSize: "0.68rem",
          color: "#94a3b8"
        }}
      >
        Click person to highlight contacts & relations • Drag nodes • Scroll to Zoom
      </div>
    </div>
  );
}
