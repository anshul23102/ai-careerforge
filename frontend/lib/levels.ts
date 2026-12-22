export function getLevelColor(level?: string): string {
  switch (level) {
    case 'Beginner': return '#f97316'
    case 'Intermediate': return '#eab308'
    case 'Advanced': return '#3b82f6'
    case 'Expert': return '#34d399'
    default: return '#94a3b8'
  }
}
