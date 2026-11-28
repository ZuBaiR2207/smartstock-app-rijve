export type StockTone = 'out' | 'critical' | 'low' | 'fine';

interface LevelGaugeProps {
  label: string;
  quantity: number;
  unit: string;
  safetyStock: number;
  reorderPoint: number;
  targetLevel?: number | null;
  onOrder?: number;
  tone: StockTone;
  stateWord: string;
}

// The gauge shows quantity against the reorder point: fill, notches and the
// incoming segment. Colour is only a second signal; the words carry the state.
export function LevelGauge({
  label,
  quantity,
  unit,
  safetyStock,
  reorderPoint,
  targetLevel,
  onOrder = 0,
  tone,
  stateWord,
}: LevelGaugeProps) {
  const max = gaugeMax(quantity, reorderPoint, targetLevel);
  const fill = fraction(quantity, max) * 100;
  const reorder = fraction(reorderPoint, max) * 100;
  const safety = fraction(safetyStock, max) * 100;
  const onOrderWidth = Math.max(0, Math.min(fraction(onOrder, max) * 100, 100 - fill));

  return (
    <div
      className="gauge"
      role="meter"
      aria-valuemin={0}
      aria-valuemax={round(max)}
      aria-valuenow={round(quantity)}
      aria-label={`${label}: ${round(quantity)} ${unit}, ${stateWord}`}
    >
      <span className="gauge-fill" data-tone={tone} style={{ width: `${fill}%` }} />
      {onOrder > 0 ? (
        <span className="gauge-on-order" style={{ left: `${fill}%`, width: `${onOrderWidth}%` }} />
      ) : null}
      <span className="gauge-notch gauge-notch--safety" style={{ left: `${safety}%` }} />
      <span className="gauge-notch gauge-notch--reorder" style={{ left: `${reorder}%` }} />
    </div>
  );
}

function gaugeMax(quantity: number, reorderPoint: number, targetLevel?: number | null): number {
  if (targetLevel != null && targetLevel > 0) return targetLevel;
  return Math.max(reorderPoint * 1.5, quantity, 1);
}

function fraction(value: number, max: number): number {
  if (max <= 0) return 0;
  return Math.min(Math.max(value / max, 0), 1);
}

function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}
