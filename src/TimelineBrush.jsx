import React, { useRef, useEffect } from "react";
import * as d3 from "d3";

export default function TimelineBrush({ timeline, selectedRange, onBrushChange }) {
  const svgRef = useRef(null);

  useEffect(() => {
    if (!timeline || timeline.length === 0 || !svgRef.current) return;

    const margin = { top: 10, right: 30, bottom: 25, left: 40 };
    const width = svgRef.current.clientWidth - margin.left - margin.right;
    const height = 90 - margin.top - margin.bottom;

    const svg = d3.select(svgRef.current);
    svg.selectAll("*").remove();

    const g = svg.append("g")
      .attr("transform", `translate(${margin.left},${margin.top})`);

    // Parse and sort dates
    const parsedData = timeline
      .map(d => ({ date: new Date(d.timestamp) }))
      .filter(d => !isNaN(d.date))
      .sort((a, b) => a.date - b.date);

    if (parsedData.length === 0) return;

    const x = d3.scaleTime()
      .domain(d3.extent(parsedData, d => d.date))
      .range([0, width]);

    // Group dates into bins for bar histogram
    const histogram = d3.histogram()
      .value(d => d.date)
      .domain(x.domain())
      .thresholds(x.ticks(40));

    const bins = histogram(parsedData);

    const y = d3.scaleLinear()
      .domain([0, d3.max(bins, d => d.length)])
      .range([height, 0]);

    // Draw bars
    g.selectAll(".bar")
      .data(bins)
      .enter().append("rect")
      .attr("class", "bar")
      .attr("x", d => x(d.x0))
      .attr("width", d => Math.max(0, x(d.x1) - x(d.x0) - 1))
      .attr("y", d => y(d.length))
      .attr("height", d => height - y(d.length))
      .attr("fill", "rgba(6, 182, 212, 0.4)")
      .attr("rx", 2);

    // X Axis
    g.append("g")
      .attr("transform", `translate(0,${height})`)
      .call(d3.axisBottom(x).ticks(5).tickFormat(d3.timeFormat("%b %d")))
      .call(g => g.select(".domain").attr("stroke", "rgba(255,255,255,0.1)"))
      .call(g => g.selectAll(".tick line").attr("stroke", "rgba(255,255,255,0.1)"))
      .call(g => g.selectAll(".tick text").attr("fill", "var(--text-secondary)").attr("font-size", "0.7rem"));

    // Set up D3 Brush
    const brush = d3.brushX()
      .extent([[0, 0], [width, height]])
      .on("brush end", brushed);

    const brushG = g.append("g")
      .attr("class", "brush")
      .call(brush);

    // Initial brush position
    if (selectedRange && selectedRange[0] && selectedRange[1]) {
      brushG.call(brush.move, [x(selectedRange[0]), x(selectedRange[1])]);
    }

    function brushed(event) {
      if (!event.selection) {
        onBrushChange(null);
        return;
      }
      const [x0, x1] = event.selection.map(x.invert);
      onBrushChange([x0, x1]);
    }

  }, [timeline, onBrushChange]);

  return (
    <div style={{ width: "100%", background: "var(--bg-secondary)", borderRadius: "8px", border: "1px solid var(--border-color)", padding: "0.75rem 1rem", boxSizing: "border-box" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.25rem" }}>
        <span style={{ fontSize: "0.75rem", color: "var(--text-muted)", fontWeight: "bold", textTransform: "uppercase" }}>Interactive Timeline Brush Filter</span>
        <span style={{ fontSize: "0.7rem", color: "var(--accent-cyan)", fontFamily: "var(--font-mono)" }}>
          {selectedRange ? `${selectedRange[0].toLocaleDateString()} - ${selectedRange[1].toLocaleDateString()}` : "Drag to filter specific range"}
        </span>
      </div>
      <svg ref={svgRef} style={{ width: "100%", height: "90px", overflow: "visible" }}></svg>
    </div>
  );
}
