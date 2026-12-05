import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  LabelList,
  Pie,
  PieChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Card } from '../ui/Primitives';
import { EmptyState } from './Patterns';

const color = (index) => `hsl(var(--chart-${(index % 4) + 1}))`;
const sliceColor = (item, index) =>
  ['success', 'danger', 'warning'].includes(item.tone)
    ? `hsl(var(--${item.tone}-foreground))`
    : color(index);
export function ChartCard({
  title,
  description,
  data = [],
  kind = 'bar',
  xKey = 'name',
  series = [{ key: 'value', name: 'Score' }],
  unit = '',
  action,
  height = 240,
  showValues = false,
}) {
  const axes = [
    <CartesianGrid key="grid" vertical={false} stroke="hsl(var(--border))" strokeDasharray="3 4" />,
    <XAxis
      key="x"
      dataKey={xKey}
      tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }}
      tickLine={false}
      axisLine={false}
      dy={8}
    />,
    <YAxis
      key="y"
      tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }}
      tickLine={false}
      axisLine={false}
      width={56}
      unit={unit}
      domain={unit === '%' ? [0, 100] : undefined}
      allowDecimals={unit === '%'}
    />,
  ];
  const tooltip = (
    <Tooltip
      contentStyle={{
        background: 'hsl(var(--card))',
        border: '1px solid hsl(var(--border))',
        borderRadius: 12,
        color: 'hsl(var(--foreground))',
      }}
    />
  );
  let chart;
  if (kind === 'line')
    chart = (
      <LineChart data={data} margin={{ top: showValues ? 28 : 16, right: 28, left: 8, bottom: 8 }}>
        {axes}
        {tooltip}
        {series.map((item, index) => (
          <Line
            key={item.key}
            type="monotone"
            dataKey={item.key}
            name={item.name}
            stroke={color(index)}
            strokeWidth={2.5}
            strokeDasharray={item.dashed ? '6 4' : undefined}
            dot={item.dashed ? false : { r: 4, strokeWidth: 2 }}
            activeDot={{ r: 5 }}
            isAnimationActive={false}
          >
            {showValues && data.length <= 3 && !item.dashed && (
              <LabelList
                dataKey={item.key}
                position="top"
                offset={10}
                formatter={(value) => `${value}${unit}`}
                fill="hsl(var(--foreground))"
                fontSize={12}
              />
            )}
          </Line>
        ))}
      </LineChart>
    );
  else if (kind === 'donut')
    chart = (
      <PieChart>
        {tooltip}
        <Pie
          data={data}
          dataKey={series[0].key}
          nameKey={xKey}
          innerRadius="60%"
          outerRadius="85%"
          paddingAngle={4}
          cornerRadius={4}
          isAnimationActive={false}
        >
          {data.map((item, index) => (
            <Cell key={item[xKey]} fill={sliceColor(item, index)} stroke="hsl(var(--card))" />
          ))}
        </Pie>
      </PieChart>
    );
  else if (kind === 'radar')
    chart = (
      <RadarChart data={data} outerRadius="75%">
        <PolarGrid stroke="hsl(var(--border))" />
        {unit === '%' && <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />}
        <PolarAngleAxis
          dataKey={xKey}
          tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }}
        />
        {tooltip}
        {series.map((item, index) => (
          <Radar
            key={item.key}
            dataKey={item.key}
            name={item.name}
            stroke={color(index)}
            fill={color(index)}
            fillOpacity={0.12}
            isAnimationActive={false}
          />
        ))}
      </RadarChart>
    );
  else
    chart = (
      <BarChart data={data} margin={{ top: 16, right: 28, left: 8, bottom: 8 }}>
        {axes}
        {tooltip}
        {series.map((item, index) => (
          <Bar
            key={item.key}
            dataKey={item.key}
            name={item.name}
            fill={color(index)}
            radius={[5, 5, 0, 0]}
            maxBarSize={32}
            isAnimationActive={false}
          />
        ))}
      </BarChart>
    );
  return (
    <Card className="ui-chart-card">
      <header className="ui-section-heading">
        <div>
          <h3>{title}</h3>
          {description && <p className="ui-description">{description}</p>}
        </div>
        {action}
      </header>
      {data.length ? (
        <>
          <div
            style={{ height, minWidth: 0 }}
            role="img"
            aria-label={`${title}. Exact values are available in the data table.`}
          >
            <ResponsiveContainer width="100%" height="100%">
              {chart}
            </ResponsiveContainer>
          </div>
          <div className="ui-chart-legend">
            {kind === 'donut'
              ? data.map((item, index) => (
                  <span key={item[xKey]}>
                    <i style={{ background: sliceColor(item, index) }} />
                    {item[xKey]}
                    <strong>
                      {item[series[0].key]}
                      {unit}
                    </strong>
                  </span>
                ))
              : series.map((item, index) => (
                  <span key={item.key}>
                    <i style={{ background: color(index) }} />
                    {item.name}
                  </span>
                ))}
          </div>
          <details className="ui-chart-data">
            <summary>View data table</summary>
            <div className="ui-table-scroll">
              <table className="ui-table">
                <caption className="sr-only">{title} exact values</caption>
                <thead>
                  <tr>
                    <th scope="col">Category</th>
                    {series.map((item) => (
                      <th scope="col" key={item.key}>
                        {item.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.map((row, index) => (
                    <tr key={`${row[xKey]}-${index}`}>
                      <th scope="row">{row[xKey]}</th>
                      {series.map((item) => (
                        <td key={item.key}>
                          {row[item.key] ?? '—'}
                          {row[item.key] == null ? '' : unit}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      ) : (
        <EmptyState
          title="Your progress starts here"
          description="Complete an exam to see your performance over time."
        />
      )}
    </Card>
  );
}
export function BarChartCard(props) {
  return <ChartCard {...props} kind="bar" />;
}
export function LineChartCard(props) {
  return <ChartCard {...props} kind="line" />;
}
export function DonutChartCard(props) {
  return <ChartCard {...props} kind="donut" />;
}
export function RadarChartCard(props) {
  return <ChartCard {...props} kind="radar" />;
}
