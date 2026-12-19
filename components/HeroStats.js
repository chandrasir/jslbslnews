import { getStats } from '../lib/db';
import { DEFAULT_STATS } from '../lib/stats';

// The boxes on the right side of the home page banner.
// Numbers come from the database (edit them in /admin -> तथ्याङ्क र ब्याकअप).
export default async function HeroStats() {
  let items = DEFAULT_STATS;
  try {
    const saved = await getStats();
    if (Array.isArray(saved) && saved.length > 0) items = saved;
  } catch (e) {
    console.error('Could not load stats', e);
  }
  return (
    <div className="hero-cards">
      {items.map((s, i) => (
        <div className="stat" key={i}>
          <b>{s.value}</b>
          <span>{s.label}</span>
        </div>
      ))}
    </div>
  );
}
