import React, { useRef, useEffect, useState } from "react";
import * as d3 from "d3";
import { Info } from "lucide-react";

/**
 * ForceGraph — High-Fidelity Forensic Correlation Mapping Component.
 * Features concentric radar orbits, glowing node rings, custom SVG/Unicode icons per entity,
 * and colored link badges matching the reference design.
 */

// Helper to determine node type, color, labelType, and icon based on entity data
function getNodeMeta(node) {
  const id = node.id.toLowerCase();
  const type = node.type ? node.type.toLowerCase() : "";

  if (id.includes("server") || id.includes("db") || id.includes("database") || id.includes("aegis") || id.includes("finance") || id.includes("hr")) {
    return {
      color: id.includes("finance") ? "#10b981" : "#a855f7",
      labelType: "ASSET",
      role: id.includes("finance") ? "Finance DB" : "DB Server",
      icon: "🖥️"
    };
  } else if (id.includes("usb") || id.includes("device") || id.includes("phone")) {
    return {
      color: "#3b82f6",
      labelType: "DEVICE",
      role: "Device",
      icon: "📱"
    };
  } else if (id.includes("ext") || id.includes("ip") || id.includes("203.")) {
    return {
      color: "#10b981",
      labelType: "EXTERNAL",
      role: "External IP",
      icon: "🌐"
    };
  } else if (type === "suspect" || id.includes("vance") || id.includes("ethan") || id.includes("s-1") || id.includes("s-3")) {
    return {
      color: "#f43f5e",
      labelType: "SUSPECT",
      role: "Suspect",
      icon: "🕵️"
    };
  } else if (type === "flagged" || id.includes("wei") || id.includes("burner")) {
    return {
      color: "#f59e0b",
      labelType: "FLAGGED",
      role: "Flagged Node",
      icon: "⚠️"
    };
  }
  
  // Fallback default mapping
  return {
    color: "#a855f7",
    labelType: "ASSOCIATE",
    role: "Associate",
    icon: "👤"
  };
}

// Helper to assign radial distance based on node type
function getNodeRadius(node) {
  const meta = getNodeMeta(node);
  switch (meta.labelType) {
    case "ASSET":
      return 80;
    case "DEVICE":
      return 130;
    case "EXTERNAL":
      return 180;
    case "SUSPECT":
      return 220;
    case "FLAGGED":
      return 260;
    default:
      return 150;
  }
}

// Maps dataset link types onto standard interaction colors & names
function getLinkMeta(type) {
  const t = type ? type.toLowerCase() : "";
  if (t.includes("call") || t.includes("voice")) {
    return { color: "#3b82f6", name: "Call" };
  } else if (t.includes("whatsapp") || t.includes("chat") || t.includes("signal") || t.includes("burner") || t.includes("message") || t.includes("coordination")) {
    return { color: "#10b981", name: "WhatsApp" };
  } else if (t.includes("email") || t.includes("mail")) {
    return { color: "#a855f7", name: "Email" };
  } else if (t.includes("file") || t.includes("transfer") || t.includes("data") || t.includes("extortion")) {
    return { color: "#f97316", name: "File Transfer" };
  } else if (t.includes("suspicious") || t.includes("danger") || t.includes("threat")) {
    return { color: "#ef4444", name: "Suspicious" };
  }
  return { color: "#3b82f6", name: "Call" };
}

export default function ForceGraph({ 
  graphData, 
  onNodeSelect, 
  selectedNodeId,
  timeRange = "Last 30 Days",
  viewMode = "All Interactions",
  riskFilter = "All Risks",
  entityFilter = [],
  strengthThreshold = 0,
  activeCase = null,
  brushedRange = null
}) {
  const svgRef = useRef(null);
  const containerRef = useRef(null);
  const [dimensions, setDimensions] = useState({ width: 800, height: 500 });

  // Keep responsive size updated
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const ro = new ResizeObserver(entries => {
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

  // Main Render loop
  useEffect(() => {
    if (!graphData || !svgRef.current) return;
    const { width, height } = dimensions;
    const svg = d3.select(svgRef.current);
    svg.selectAll("*").remove();

    // 1. FILTER NODES & LINKS CLIENT-SIDE
    let filteredNodes = graphData.nodes.map(n => ({ ...n }));
    let filteredLinks = graphData.links.map(l => ({ ...l }));

    // A. Filter by dynamic Time Range or Brushed Range Selection
    if (activeCase && activeCase.timeline && activeCase.timeline.length > 0) {
      const timestamps = activeCase.timeline.map(t => new Date(t.timestamp).getTime()).filter(t => !isNaN(t));
      const maxTime = timestamps.length > 0 ? Math.max(...timestamps) : Date.now();
      
      let cutoffTime = 0;
      let rangeEnd = maxTime;

      if (brushedRange && brushedRange[0] && brushedRange[1]) {
        cutoffTime = new Date(brushedRange[0]).getTime();
        rangeEnd = new Date(brushedRange[1]).getTime();
      } else {
        if (timeRange === "Last 24 Hours") {
          cutoffTime = maxTime - 24 * 60 * 60 * 1000;
        } else if (timeRange === "Last 7 Days") {
          cutoffTime = maxTime - 7 * 24 * 60 * 60 * 1000;
        } else if (timeRange === "Last 30 Days") {
          cutoffTime = maxTime - 30 * 24 * 60 * 60 * 1000;
        }
      }

      if (cutoffTime > 0 || (brushedRange && brushedRange[0])) {
        // Find communication events that fall within this window
        const validEvents = activeCase.timeline.filter(t => {
          const tTime = new Date(t.timestamp).getTime();
          return !isNaN(tTime) && tTime >= cutoffTime && tTime <= rangeEnd;
        });

        // Compute dynamic link weights (value) based on events in time range
        // Create an interaction counter for each link pair
        const pairKeyCounts = {};
        validEvents.forEach(e => {
          if (e.actor && e.recipient && e.recipient !== "None") {
            const key1 = `${e.actor}::${e.recipient}`;
            const key2 = `${e.recipient}::${e.actor}`;
            pairKeyCounts[key1] = (pairKeyCounts[key1] || 0) + 1;
            pairKeyCounts[key2] = (pairKeyCounts[key2] || 0) + 1;
          }
        });

        // Update link values
        filteredLinks = filteredLinks.map(l => {
          const directKey = `${l.source}::${l.target}`;
          const reverseKey = `${l.target}::${l.source}`;
          const newValue = pairKeyCounts[directKey] || pairKeyCounts[reverseKey] || 0;
          return { ...l, value: newValue };
        });

        // Recalculate node communication counts
        const nodeEventCounts = {};
        validEvents.forEach(e => {
          if (e.actor) {
            nodeEventCounts[e.actor] = (nodeEventCounts[e.actor] || 0) + 1;
          }
          if (e.recipient && e.recipient !== "None") {
            nodeEventCounts[e.recipient] = (nodeEventCounts[e.recipient] || 0) + 1;
          }
        });

        filteredNodes = filteredNodes.map(n => ({
          ...n,
          count: nodeEventCounts[n.id] || 0
        }));
      }
    }

    // B. Filter by Risk level (View Mode)
    if (viewMode === "High Risk Only" || riskFilter === "High Risk") {
      filteredNodes = filteredNodes.filter(n => n.type === "suspect" || n.type === "flagged");
      const validNodeIds = new Set(filteredNodes.map(n => n.id));
      filteredLinks = filteredLinks.filter(l => validNodeIds.has(l.source) && validNodeIds.has(l.target));
    } else if (riskFilter === "Flagged Only") {
      filteredNodes = filteredNodes.filter(n => n.type === "flagged");
      const validNodeIds = new Set(filteredNodes.map(n => n.id));
      filteredLinks = filteredLinks.filter(l => validNodeIds.has(l.source) && validNodeIds.has(l.target));
    }

    // C. Filter by Entity Subtype/Filter (Multiselect checklist)
    if (entityFilter && entityFilter.length > 0) {
      filteredNodes = filteredNodes.filter(n => {
        const meta = getNodeMeta(n);
        return entityFilter.includes(meta.labelType);
      });
      const validNodeIds = new Set(filteredNodes.map(n => n.id));
      filteredLinks = filteredLinks.filter(l => validNodeIds.has(l.source) && validNodeIds.has(l.target));
    }

    // D. Filter by Relationship Strength Threshold (link value)
    if (strengthThreshold > 0) {
      filteredLinks = filteredLinks.filter(l => l.value >= strengthThreshold);
      // Keep only nodes that have at least one link after strength filter, or are suspect/flagged
      const connectedNodeIds = new Set();
      filteredLinks.forEach(l => {
        connectedNodeIds.add(l.source);
        connectedNodeIds.add(l.target);
      });
      filteredNodes = filteredNodes.filter(n => connectedNodeIds.has(n.id) || n.type === "suspect" || n.type === "flagged");
    }

    // Ensure links with <= 0 value are hidden
    filteredLinks = filteredLinks.filter(l => l.value > 0);

    const defs = svg.append("defs");


    // Glow halos
    const addGlow = (id, deviation) => {
      const glow = defs.append("filter").attr("id", id).attr("x", "-50%").attr("y", "-50%").attr("width", "200%").attr("height", "200%");
      glow.append("feGaussianBlur").attr("stdDeviation", deviation).attr("result", "blur");
      glow.append("feComposite").attr("in", "SourceGraphic").attr("in2", "blur").attr("operator", "over");
    };
    addGlow("nodeGlow", 6);
    addGlow("nodeGlowStrong", 12);
    addGlow("linkGlow", 2);

    const g = svg.append("g");

    // Click background to clear selection
    svg.insert("rect", ":first-child")
      .attr("width", width)
      .attr("height", height)
      .attr("fill", "transparent")
      .style("pointer-events", "all")
      .on("click", () => onNodeSelect && onNodeSelect(null));

    // Concentric Dashed Radar Rings
    const rings = [70, 130, 200, 280];
    rings.forEach(radius => {
      g.append("circle")
        .attr("cx", width / 2)
        .attr("cy", height / 2)
        .attr("r", radius)
        .attr("fill", "none")
        .attr("stroke", "rgba(255,255,255,0.03)")
        .attr("stroke-width", 1)
        .attr("stroke-dasharray", "4,6");
    });

    const zoomBehavior = d3.zoom()
      .scaleExtent([0.5, 3])
      .on("zoom", (event) => g.attr("transform", event.transform));
    svg.call(zoomBehavior);

    // Forces setup
    const simulation = d3.forceSimulation(filteredNodes)
      .force("radial", d3.forceRadial(d => getNodeRadius(d), width / 2, height / 2).strength(0.5))
      .force("link", d3.forceLink(filteredLinks).id(d => d.id).distance(150))
      .force("charge", d3.forceManyBody().strength(-400))
      .force("center", d3.forceCenter(width / 2, height / 2))
      .force("collision", d3.forceCollide().radius(60));

    // Render links
    const linkGroup = g.append("g").attr("class", "links");
    const linkElements = linkGroup.selectAll("g")
      .data(filteredLinks)
      .join("g");

    const linkLines = linkElements.append("line")
      .attr("stroke", d => getLinkMeta(d.type).color)
      .attr("stroke-width", 1.8)
      .attr("filter", "url(#linkGlow)")
      .style("opacity", 0.65);

    // Numbered link badges centered along lines
    const linkBadges = linkElements.append("g")
      .style("cursor", "default");

    linkBadges.append("rect")
      .attr("width", 22)
      .attr("height", 14)
      .attr("rx", 3)
      .attr("fill", "#0a0f1a")
      .attr("stroke", d => getLinkMeta(d.type).color)
      .attr("stroke-width", 1)
      .style("opacity", 0.95);

    linkBadges.append("text")
      .attr("fill", d => getLinkMeta(d.type).color)
      .attr("font-size", "8.5px")
      .attr("font-weight", 800)
      .attr("font-family", "var(--font-mono, monospace)")
      .attr("text-anchor", "middle")
      .attr("dy", "10px");

    // Render nodes
    const nodeGroup = g.append("g").attr("class", "nodes");
    const nodeElements = nodeGroup.selectAll("g")
      .data(filteredNodes)
      .join("g")
      .style("cursor", "pointer")
      .call(d3.drag()
        .on("start", (event, d) => {
          if (!event.active) simulation.alphaTarget(0.2).restart();
          d.fx = d.x; d.fy = d.y;
        })
        .on("drag", (event, d) => {
          d.fx = event.x; d.fy = event.y;
        })
        .on("end", (event, d) => {
          if (!event.active) simulation.alphaTarget(0);
          d.fx = null; d.fy = null;
        })
      )
      .on("click", (event, d) => {
        event.stopPropagation();
        onNodeSelect && onNodeSelect(d);
      });

    // Node outer glowing halo ring
    nodeElements.append("circle")
      .attr("r", 26)
      .attr("fill", "none")
      .attr("stroke", d => getNodeMeta(d).color)
      .attr("stroke-width", 2)
      .style("opacity", d => d.id === selectedNodeId ? 0.8 : 0.25)
      .attr("filter", d => d.id === selectedNodeId ? "url(#nodeGlowStrong)" : "url(#nodeGlow)");

    // Inner node circle
    nodeElements.append("circle")
      .attr("r", 18)
      .attr("fill", "#0a0f1a")
      .attr("stroke", d => getNodeMeta(d).color)
      .attr("stroke-width", 1.5);

    // Draw Unicode / Emoji Icon inside node
    nodeElements.append("text")
      .attr("text-anchor", "middle")
      .attr("dy", "5px")
      .attr("font-size", "14px")
      .text(d => getNodeMeta(d).icon);

    // Text labels
    // Entity ID Name
    nodeElements.append("text")
      .attr("dy", 38)
      .attr("text-anchor", "middle")
      .attr("fill", "#ffffff")
      .attr("font-size", "10px")
      .attr("font-weight", 700)
      .text(d => d.id);

    // Node Type label
    nodeElements.append("text")
      .attr("dy", 48)
      .attr("text-anchor", "middle")
      .attr("fill", d => getNodeMeta(d).color)
      .attr("font-size", "7.5px")
      .attr("font-weight", 800)
      .text(d => getNodeMeta(d).labelType);

    // Update positions on tick
    simulation.on("tick", () => {
      linkLines
        .attr("x1", d => d.source.x)
        .attr("y1", d => d.source.y)
        .attr("x2", d => d.target.x)
        .attr("y2", d => d.target.y);

      linkBadges
        .attr("transform", d => {
          const cx = (d.source.x + d.target.x) / 2;
          const cy = (d.source.y + d.target.y) / 2;
          return `translate(${cx - 11}, ${cy - 7})`;
        });

      linkBadges.select("text")
        .text(d => d.value)
        .attr("dx", 11);

      nodeElements.attr("transform", d => `translate(${d.x}, ${d.y})`);
    });

    return () => simulation.stop();
  }, [graphData, dimensions, selectedNodeId, viewMode, riskFilter, entityFilter, strengthThreshold]);

  return (
    <div ref={containerRef} style={{ width: "100%", height: "100%", minHeight: "500px", display: "flex", flexDirection: "column", position: "relative", backgroundColor: "#070c16", borderRadius: "8px", border: "1px solid var(--border-color)", padding: "1rem" }}>
      <svg
        ref={svgRef}
        width={dimensions.width - 32}
        height={dimensions.height - 40}
        style={{ display: "block", background: "radial-gradient(circle at center, #0a0f1d 0%, #070a13 100%)", borderRadius: "6px" }}
      />

      {/* Legend Block */}
      <div style={{
        position: "absolute",
        bottom: "1.5rem",
        left: "1.5rem",
        display: "flex",
        flexDirection: "column",
        gap: "0.4rem",
        padding: "0.6rem 0.8rem",
        background: "rgba(10, 15, 26, 0.9)",
        border: "1px solid rgba(255,255,255,0.08)",
        borderRadius: "6px",
        fontSize: "0.7rem",
        color: "#9ca3af"
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: "6px", borderBottom: "1px solid rgba(255,255,255,0.06)", paddingBottom: "0.3rem", marginBottom: "0.2rem", fontWeight: 700, color: "#fff" }}>
          <span>Interaction Map Legend</span>
        </div>
        <span style={{ display: "flex", alignItems: "center", gap: "6px" }}><span style={{ width: 12, height: 2, background: "#3b82f6", display: "inline-block" }} /> Call</span>
        <span style={{ display: "flex", alignItems: "center", gap: "6px" }}><span style={{ width: 12, height: 2, background: "#10b981", display: "inline-block" }} /> WhatsApp</span>
        <span style={{ display: "flex", alignItems: "center", gap: "6px" }}><span style={{ width: 12, height: 2, background: "#a855f7", display: "inline-block" }} /> Email</span>
        <span style={{ display: "flex", alignItems: "center", gap: "6px" }}><span style={{ width: 12, height: 2, background: "#f97316", display: "inline-block" }} /> File Transfer</span>
        <span style={{ display: "flex", alignItems: "center", gap: "6px" }}><span style={{ width: 12, height: 2, background: "#ef4444", display: "inline-block" }} /> Suspicious</span>
      </div>

      <div style={{
        position: "absolute",
        bottom: "1.5rem",
        right: "1.5rem",
        padding: "0.3rem 0.5rem",
        background: "rgba(10, 15, 26, 0.8)",
        border: "1px solid rgba(255,255,255,0.06)",
        borderRadius: "4px",
        fontSize: "0.65rem",
        color: "#6b7280"
      }}>
        Drag nodes • Scroll to Zoom
      </div>
    </div>
  );
}

