try {
  const theme = localStorage.getItem('ai-radar:theme');
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
} catch { /* The system color scheme still applies. */ }
