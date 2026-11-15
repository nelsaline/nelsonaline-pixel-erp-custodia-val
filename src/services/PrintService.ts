export const PrintService = {
  printElement(elementId: string, documentTitle?: string): void {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    const target = document.getElementById(elementId);
    if (!target) {
      window.print();
      return;
    }

    const previousTitle = document.title;
    if (documentTitle) {
      document.title = documentTitle;
    }

    const printHost = document.createElement('div');
    printHost.id = 'adbras-print-host';
    printHost.className = 'bg-white text-slate-900 p-4';
    printHost.innerHTML = target.innerHTML;

    const style = document.createElement('style');
    style.id = 'adbras-print-isolation-style';
    style.textContent = `
      @media print {
        body > *:not(#adbras-print-host) { display: none !important; }
        #adbras-print-host { display: block !important; position: static !important; width: 100% !important; }
      }
    `;

    document.head.appendChild(style);
    document.body.appendChild(printHost);

    const cleanup = () => {
      document.title = previousTitle;
      printHost.remove();
      style.remove();
      window.removeEventListener('afterprint', cleanup);
    };

    window.addEventListener('afterprint', cleanup);
    try {
      window.print();
    } finally {
      setTimeout(() => {
        if (document.getElementById('adbras-print-host')) {
          cleanup();
        }
      }, 1000);
    }
  }
};
