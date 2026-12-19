interface JournalTotal {
  id?: string;
  label: string;
  value: string | number;
  unit?: string;
  target?: number;
}

export function JournalTotals({ label, totals }: { label: string; totals: JournalTotal[] }) {
  return (
    <dl className="journal-totals" aria-label={label}>
      {totals.map((total) => (
        <div key={total.label} id={total.id}>
          <dt>{total.label}</dt>
          <dd>
            {total.value} {total.unit && <small>{total.unit}</small>}
            {total.target ? <small className="journal-total-target"> / {total.target}</small> : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}
