import { BarElement, CategoryScale, Chart as ChartJS, LinearScale, Tooltip } from 'chart.js';
import type { ChartOptions } from 'chart.js';
import { Bar } from 'react-chartjs-2';
import { formatLength, kmToUnit } from '../geo/format';
import type { LengthGroup } from '../geo/stats';
import type { UnitSystem } from '../types/units';

ChartJS.register(BarElement, CategoryScale, LinearScale, Tooltip);

const TEXT_2 = '#4a4a4a';
const GRID = '#e6e6e6';
const BAR_HEIGHT = 26;

interface LengthBarChartProps {
  title: string;
  groups: LengthGroup[];
  units: UnitSystem;
  /** One color per bar (identity) or a single color (one series). */
  colors: string[] | string;
}

/**
 * Horizontal bar chart of length per group. The value is part of each bar's axis label, so
 * no number depends on hovering or on color; a table version sits under the chart.
 */
export function LengthBarChart({ title, groups, units, colors }: LengthBarChartProps) {
  const unit = units === 'imperial' ? 'mi' : 'km';
  const labels = groups.map((g) => `${g.label}  ${formatLength(g.km, units)}`);
  const data = {
    labels,
    datasets: [
      {
        label: `Length (${unit})`,
        data: groups.map((g) => kmToUnit(g.km, units)),
        backgroundColor: colors,
        borderRadius: 4,
        borderSkipped: 'start' as const,
        barThickness: 14,
      },
    ],
  };
  const options: ChartOptions<'bar'> = {
    indexAxis: 'y',
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 200 },
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          title: (items) => groups[items[0]?.dataIndex ?? 0]?.label ?? '',
          label: (item) => {
            const g = groups[item.dataIndex];
            return g
              ? `${formatLength(g.km, units)} in ${g.count.toLocaleString('en-US')} segments`
              : '';
          },
        },
      },
    },
    scales: {
      x: {
        beginAtZero: true,
        grid: { color: GRID },
        border: { display: false },
        ticks: {
          color: TEXT_2,
          maxTicksLimit: 4,
          callback: (v) => `${Number(v).toLocaleString('en-US')} ${unit}`,
        },
      },
      y: {
        grid: { display: false },
        border: { display: false },
        ticks: { color: TEXT_2, font: { size: 12 } },
      },
    },
  };
  const summary = groups.map((g) => `${g.label} ${formatLength(g.km, units)}`).join(', ');

  return (
    <figure className="chart">
      <figcaption className="chart-title">{title}</figcaption>
      <div className="chart-canvas" style={{ height: groups.length * BAR_HEIGHT + 36 }}>
        <Bar data={data} options={options} role="img" aria-label={`${title}: ${summary}`} />
      </div>
      <details className="chart-table">
        <summary>Show as table</summary>
        <table>
          <thead>
            <tr>
              <th scope="col">
                {title.replace(/^Length by /, '').replace(/^\w/, (c) => c.toUpperCase())}
              </th>
              <th scope="col">Length</th>
              <th scope="col">Segments</th>
            </tr>
          </thead>
          <tbody>
            {groups.map((g) => (
              <tr key={g.key}>
                <th scope="row">{g.label}</th>
                <td>{formatLength(g.km, units)}</td>
                <td>{g.count.toLocaleString('en-US')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

export default LengthBarChart;
