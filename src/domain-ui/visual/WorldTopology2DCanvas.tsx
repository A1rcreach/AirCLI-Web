import type { MouseEvent as ReactMouseEvent, RefObject } from "react";
import {
  formatViewBox,
  type CalloutLabel,
  type GeoCountryFeature,
  type RegionCluster,
  type TopologyArc,
  type ViewBoxRect,
} from "../../primitive/geo";
import { beaconColorVar } from "./world-topology-model";

export interface WorldTopology2DCanvasProps {
  readonly svgRef: RefObject<SVGSVGElement | null>;
  readonly uid: string;
  readonly locale: "zh" | "en";
  readonly targetViewBox: ViewBoxRect;
  readonly glowCenter: { readonly cx: string; readonly cy: string };
  readonly spherePath: string;
  readonly graticulePath: string;
  readonly orderedCountries: { readonly unlit: readonly GeoCountryFeature[]; readonly lit: readonly GeoCountryFeature[] } | null;
  readonly arcs: readonly TopologyArc[];
  readonly clusters: readonly RegionCluster[];
  readonly labels: readonly CalloutLabel[];
  readonly selectedRegion: string | null;
  readonly hoveredKey: string | null;
  readonly activeKey: string | null;
  readonly strokeScale: number;
  readonly beaconScale: number;
  readonly onBeaconEnter: (key: string) => void;
  readonly onBeaconLeave: (key: string) => void;
  readonly onBeaconFocus: (key: string) => void;
  readonly onBeaconBlur: () => void;
  readonly onSelectCluster: (key: string) => void;
  readonly onBackgroundClick?: (e: ReactMouseEvent<SVGSVGElement>) => void;
}

/** 2D Natural Earth 50m 光学矢量地图画布（球面经纬网、国家轮廓、Hub→Edge 弧线、光学信标与零重叠城市微标注） */
export function WorldTopology2DCanvas({
  svgRef,
  uid,
  locale,
  targetViewBox,
  glowCenter,
  spherePath,
  graticulePath,
  orderedCountries,
  arcs,
  clusters,
  labels,
  selectedRegion,
  hoveredKey,
  activeKey,
  strokeScale,
  beaconScale,
  onBeaconEnter,
  onBeaconLeave,
  onBeaconFocus,
  onBeaconBlur,
  onSelectCluster,
  onBackgroundClick,
}: WorldTopology2DCanvasProps) {
  const handleSelectCluster = onSelectCluster;
  return (
          <svg
            ref={svgRef}
            viewBox={formatViewBox(targetViewBox)}
            preserveAspectRatio="xMidYMid meet"
            className="block h-full w-full"
            role="img"
            aria-label={locale === "en" ? "World host distribution map" : "全球主机分布拓扑图"}
            onClick={onBackgroundClick}
          >
            <defs>
              {/* 活跃集群柔和大气辉光 */}
              <radialGradient id={`${uid}-glow`} cx={glowCenter.cx} cy={glowCenter.cy} r="54%">
                <stop offset="0%" stopColor="var(--map-ocean-glow)" stopOpacity="1" />
                <stop offset="72%" stopColor="var(--map-ocean-glow)" stopOpacity="0.18" />
                <stop offset="100%" stopColor="transparent" stopOpacity="0" />
              </radialGradient>

              {/* 纯净中性陆地磨砂渐变（零斜线纹路） */}
              <linearGradient id={`${uid}-land`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--map-land-start)" />
                <stop offset="100%" stopColor="var(--map-land-end)" />
              </linearGradient>

              {/* 点亮国家 Dawn Rose × Daylight Ice 光学渐变 */}
              <linearGradient id={`${uid}-lit`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="var(--map-lit-fill-start)" />
                <stop offset="100%" stopColor="var(--map-lit-fill-end)" />
              </linearGradient>

              {/* 球面裁切区域 */}
              <clipPath id={`${uid}-sphere-clip`}>
                <path d={spherePath} />
              </clipPath>

              {/* 点亮国家与弧线柔光滤镜 */}
              <filter id={`${uid}-lit-glow`} x="-15%" y="-15%" width="130%" height="130%">
                <feGaussianBlur stdDeviation={2.2 * strokeScale} result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>

              <filter id={`${uid}-beacon-glow`} x="-120%" y="-120%" width="340%" height="340%">
                <feGaussianBlur stdDeviation={3.2 * beaconScale} result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* 第 1 层：Natural Earth 球面大气层与极克制球面经纬网 */}
            <g data-layer="ocean">
              <path d={spherePath} fill={`url(#${uid}-glow)`} />
              <g clipPath={`url(#${uid}-sphere-clip)`}>
                <path
                  d={graticulePath}
                  fill="none"
                  stroke="var(--map-grid-line)"
                  strokeWidth={0.55 * strokeScale}
                />
              </g>
              <path
                d={spherePath}
                fill="none"
                stroke="var(--map-grid-major)"
                strokeWidth={0.75 * strokeScale}
              />
            </g>

            {/* 第 2 层：50m 高精度国家轮廓（零斜线，纯粹光学磨砂 + 点亮国家微光） */}
            <g data-layer="countries" clipPath={`url(#${uid}-sphere-clip)`}>
              {orderedCountries?.unlit.map((c) => (
                <path
                  key={c.uid}
                  data-country={c.code || undefined}
                  data-lit="false"
                  d={c.d}
                  fill={`url(#${uid}-land)`}
                  stroke="var(--map-border-stroke)"
                  strokeWidth={0.48 * strokeScale}
                  strokeLinejoin="round"
                />
              ))}

              {orderedCountries?.lit.map((c) => (
                <path
                  key={c.uid}
                  data-country={c.code}
                  data-lit="true"
                  d={c.d}
                  fill={`url(#${uid}-lit)`}
                  stroke="var(--map-lit-stroke)"
                  strokeWidth={0.85 * strokeScale}
                  strokeLinejoin="round"
                  filter={`url(#${uid}-lit-glow)`}
                />
              ))}
            </g>

            {/* 第 3 层：Hub → Edge 星轨二次贝塞尔连接弧线 */}
            <g data-layer="arcs" fill="none">
              {arcs.map((arc) => (
                <g key={arc.id} data-arc={arc.id}>
                  <path
                    d={arc.d}
                    stroke={arc.warning ? "var(--map-beacon-warning)" : "var(--map-arc-base)"}
                    strokeOpacity={arc.active ? 0.55 : 0.25}
                    strokeWidth={1.15 * strokeScale}
                    strokeLinecap="round"
                  />
                  {arc.active ? (
                    <path
                      d={arc.d}
                      stroke={arc.warning ? "var(--map-beacon-warning)" : "var(--map-arc-flow)"}
                      strokeWidth={1.35 * strokeScale}
                      strokeLinecap="round"
                      strokeDasharray={`${5 * strokeScale} ${7 * strokeScale}`}
                    />
                  ) : null}
                </g>
              ))}
            </g>

            {/* 第 4 层：地区光学信标点 */}
            <g data-layer="beacons">
              {clusters.map((cluster) => {
                const isSelected = selectedRegion === cluster.region.key;
                const isHovered = hoveredKey === cluster.region.key;
                const color = beaconColorVar(cluster.health);
                const rCore = (cluster.hasHub ? 4.4 : 3.4) * beaconScale;
                const rHalo = (cluster.hasHub ? 9.5 : 7.2) * beaconScale;
                const rPulse = (cluster.hasHub ? 14 : 11) * beaconScale;
                const regionName = locale === "en" ? cluster.region.nameEn : cluster.region.nameZh;
                const ariaLabel = `${regionName} (${cluster.onlineCount}/${cluster.hosts.length})`;

                return (
                  <g
                    key={cluster.region.key}
                    data-topology-trigger=""
                    data-region={cluster.region.key}
                    data-health={cluster.health}
                    transform={`translate(${cluster.x}, ${cluster.y})`}
                    role="button"
                    tabIndex={0}
                    aria-label={ariaLabel}
                    aria-pressed={isSelected}
                    className="cursor-pointer outline-none"
                    onMouseEnter={() => onBeaconEnter(cluster.region.key)}
                    onMouseLeave={() => onBeaconLeave(cluster.region.key)}
                    onFocus={() => onBeaconFocus(cluster.region.key)}
                    onBlur={onBeaconBlur}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSelectCluster(cluster.region.key);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        handleSelectCluster(cluster.region.key);
                      }
                    }}
                  >
                    {/* 透明大热区便于精准点击 */}
                    <circle r={16 * beaconScale} fill="transparent" />

                    {/* 在线地区呼吸信标：扩散光环 + 呼吸柔光晕；离线地区保持干净静止 */}
                    {cluster.onlineCount > 0 ? (
                      <>
                        <circle
                          data-beacon-halo=""
                          r={rHalo * 1.35}
                          fill={color}
                          fillOpacity={0.16}
                          filter={`url(#${uid}-beacon-glow)`}
                          className="ac-map-beacon-breathe"
                        />
                        <circle
                          data-beacon-pulse=""
                          r={rPulse}
                          fill="none"
                          stroke={color}
                          strokeWidth={0.9 * beaconScale}
                          strokeOpacity={isSelected || isHovered ? 0.7 : 0.42}
                          className="ac-map-beacon-breathe"
                        />
                      </>
                    ) : null}

                    {/* 选中态外环 */}
                    {isSelected ? (
                      <circle
                        r={rHalo + 2.8 * beaconScale}
                        fill="none"
                        stroke="var(--map-lit-stroke)"
                        strokeWidth={1.15 * beaconScale}
                      />
                    ) : null}

                    {/* 柔光晕底 */}
                    <circle
                      r={rHalo}
                      fill={color}
                      fillOpacity={isSelected || isHovered ? 0.36 : 0.22}
                      filter={`url(#${uid}-beacon-glow)`}
                    />

                    {/* 主信标核心 + 高光点 */}
                    <circle
                      r={rCore}
                      fill={color}
                      stroke="var(--map-beacon-core)"
                      strokeWidth={1.05 * beaconScale}
                    />
                    <circle r={rCore * 0.36} fill="var(--map-beacon-core)" />
                  </g>
                );
              })}
            </g>

            {/* 第 5 层：零重叠城市微标注与光学引导线 */}
            <g data-layer="labels" pointerEvents="none">
              {labels.map((label) => {
                const isActive = activeKey === label.regionKey;
                const fontSize = Math.round(label.height * 0.58 * 10) / 10;
                const radius = Math.round((label.height / 2) * 10) / 10;
                return (
                  <g key={label.regionKey} data-label={label.regionKey}>
                    {label.hasLeader ? (
                      <line
                        x1={label.anchorX}
                        y1={label.anchorY}
                        x2={label.elbowX}
                        y2={label.elbowY}
                        stroke={isActive ? "var(--map-lit-stroke)" : "var(--map-label-border)"}
                        strokeWidth={0.75 * strokeScale}
                        strokeOpacity={isActive ? 0.9 : 0.65}
                      />
                    ) : null}
                    <rect
                      x={label.boxX}
                      y={label.boxY}
                      width={label.width}
                      height={label.height}
                      rx={radius}
                      ry={radius}
                      fill="var(--map-label-bg)"
                      stroke={isActive ? "var(--map-lit-stroke)" : "var(--map-label-border)"}
                      strokeWidth={(isActive ? 0.95 : 0.65) * strokeScale}
                    />
                    <text
                      x={label.textX}
                      y={label.textY}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize={fontSize}
                      fontWeight={label.hasHub ? 600 : 500}
                      fill="var(--map-label-text)"
                    >
                      {label.text}
                    </text>
                  </g>
                );
              })}
            </g>
          </svg>
  );
}
