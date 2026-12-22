import type { Report } from '../types';

export function getMapScore(score: number, status: Report['status']) {
  const eco10 = Math.max(1, Math.min(10, 10.5 - score * 0.65));
  const level = status === 'cleaned' || eco10 >= 7.5 ? 'green' : eco10 >= 6 ? 'orange' : 'red';
  const colors = {
    green: { color: '#30D158', fill: 'rgba(48, 209, 88, 0.16)', border: 'rgba(48, 209, 88, 0.34)' },
    orange: { color: '#FF9F0A', fill: 'rgba(255, 159, 10, 0.18)', border: 'rgba(255, 159, 10, 0.36)' },
    red: { color: '#FF453A', fill: 'rgba(255, 69, 58, 0.22)', border: 'rgba(255, 69, 58, 0.36)' },
  };
  return { eco10, eco100: Math.round(eco10 * 10), level, ...colors[level] };
}
