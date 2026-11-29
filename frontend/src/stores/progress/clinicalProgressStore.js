const STORAGE_KEY = 'criza_solved_cases';

export function listSolvedCases() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item.id === 'string')
      .map((item) => ({
        id: item.id,
        title: String(item.title || 'Caso clínico'),
        specialty: String(item.specialty || ''),
        difficulty: String(item.difficulty || ''),
        score: Number(item.score) || 0,
        completedAt: String(item.completedAt || new Date().toISOString()),
      }))
      .sort((a, b) => new Date(b.completedAt) - new Date(a.completedAt));
  } catch (_) {
    return [];
  }
}

export function saveSolvedCase(record) {
  try {
    const existing = listSolvedCases().filter((item) => item.id !== record.id);
    existing.unshift({
      id: String(record.id || ''),
      title: String(record.title || 'Caso clínico'),
      specialty: String(record.specialty || ''),
      difficulty: String(record.difficulty || ''),
      score: Math.max(0, Math.min(100, Math.round(Number(record.score) || 0))),
      completedAt: String(record.completedAt || new Date().toISOString()),
    });
    localStorage.setItem(STORAGE_KEY, JSON.stringify(existing.slice(0, 60)));
  } catch (_) {
    /* localStorage indisponível */
  }
}

export function getClinicalSummary() {
  const cases = listSolvedCases();
  const total = cases.length;
  const average = total
    ? Math.round(cases.reduce((sum, item) => sum + item.score, 0) / total)
    : 0;
  return { total, average, cases };
}
