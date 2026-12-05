"use strict";

const fs = require("node:fs");
const path = require("node:path");
const echarts = require("echarts");

const label = value => typeof value === "string" && /^[\p{L}\p{N} ._:/+×()%–-]{1,45}$/u.test(value);

function validate(spec) {
    const {version, categories, series, panels, seriesColors} = spec ?? {};
    if (version !== 1 || !Array.isArray(categories) || categories.length < 1 || categories.length > 8 ||
        !categories.every(label) || new Set(categories).size !== categories.length ||
        !Array.isArray(series) || series.length < 2 || series.length > 3 || !series.every(label) ||
        new Set(series).size !== series.length ||
        (seriesColors !== undefined && (!Array.isArray(seriesColors) || seriesColors.length !== series.length ||
            seriesColors.some(color => color !== null && (typeof color !== "string" || !/^#[a-f0-9]{6}$/i.test(color))))) ||
        !Array.isArray(panels) || panels.length < 1 || panels.length > 2 ||
        panels.some(panel => !label(panel?.title) || !Array.isArray(panel.values) || panel.values.length !== series.length ||
            panel.values.some(row => !Array.isArray(row) || row.length !== categories.length ||
                row.some(n => typeof n !== "number" || !Number.isFinite(n) || n <= 0)))) {
        throw Error("Invalid additional benchmark chart");
    }
    return {categories, series, panels, seriesColors};
}

function option(data, theme, width) {
    const textStyle = {fontFamily: theme.fontFamily, fontSize: theme.fontSize, color: theme.foreground};
    const chart = {title: [], grid: [], xAxis: [], yAxis: [], series: []};
    const colors = [theme.candidate, theme.base, theme.threshold];
    data.panels.forEach((panel, i) => {
        const top = 52 + i * theme.panelHeight;
        chart.title.push({text: panel.title, left: "center", top, textStyle});
        chart.grid.push({left: 58, right: theme.gap, top: top + 37, height: theme.panelHeight - 104});
        chart.xAxis.push({gridIndex: i, type: "category", data: data.categories,
            axisLabel: {...textStyle, interval: 0, rotate: width < 720 ? 25 : 0}});
        chart.yAxis.push({gridIndex: i, type: "value", min: 0, splitNumber: 4,
            axisLabel: {...textStyle, color: theme.muted, formatter: "{value}×"},
            splitLine: {lineStyle: {color: theme.border}}});
        data.series.forEach((name, index) => {
            chart.series.push({type: "bar", name, xAxisIndex: i, yAxisIndex: i, data: panel.values[index],
                barMaxWidth: 32,
                itemStyle: {color: data.seriesColors?.[index] ?? colors[index], ...(index ? {decal: {symbol: index === 1 ? "rect" : "circle",
                    dashArrayX: index === 1 ? [1,0] : [3,3], dashArrayY: [2,4], rotation: 0.65, color: theme.background}} : {})},
                label: {show: width >= 800, position: "top", color: theme.foreground, fontSize: theme.fontSize - 2,
                    formatter: ({value}) => Number(value.toFixed(2)) + "×"}});
        });
    });
    return {...chart, animation: false, backgroundColor: theme.background, textStyle, aria: {enabled: true},
        legend: {data: data.series, top: 8, textStyle}, tooltip: {trigger: "axis", renderMode: "richText"}};
}

const safeJson = value => JSON.stringify(value).replaceAll("<", "\\u003c");

function render(directory, theme) {
    const input = path.join(directory, "comparison-extra.json");
    if (!fs.existsSync(input)) return "";
    const data = validate(JSON.parse(fs.readFileSync(input,"utf8")));
    const height = data.panels.length * theme.panelHeight + 45;
    const chart = echarts.init(null, null, {renderer: "svg", ssr: true, width: theme.width, height});
    try {
        chart.setOption(option(data, theme, theme.width));
        fs.writeFileSync(path.join(directory,"comparison-extra.svg"),chart.renderToSVGString());
    } finally {
        chart.dispose();
    }
    return `<h2>Additional benchmark comparison</h2>
<p>Ratios relative to the matched reference. Lower time is better. <a href="comparison-extra.svg" download>Download SVG</a>.</p>
<div id="extra-chart"></div>
<script>
(() => {
const container = document.getElementById("extra-chart");
const chart = echarts.init(container, null, {renderer: "svg", height: ${height}});
const option = ${option.toString()};
const data = ${safeJson(data)};
const theme = ${safeJson(theme)};
function resize() {
    chart.resize({width: container.clientWidth});
    chart.setOption(option(data, theme, container.clientWidth), true);
}
resize();
window.addEventListener("resize",resize);
})();
</script>`;
}

module.exports = {option, render, validate};
